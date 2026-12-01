import type { Db, Tx } from "../db/prisma.js";
import type { BusinessDefinition, PlayerBusiness } from "../generated/prisma/client.js";
import { Errors } from "../errors.js";
import { DISTRICTS, previousDistrict, type District } from "../economy/districts.js";
import { EVOLUTION_GEMS, evolutionOf, nextEvolutionLevel } from "../economy/evolution.js";
import {
  HELPER_MAX_LEVEL,
  helperKind,
  helperOfflineExtraMs,
  helperProfitPercent,
  helperSpeedPoints,
  helperUpgradeCost,
  withHelper,
  type HelperSubject,
} from "../economy/helpers.js";
import { bonusPercent } from "../economy/prestige.js";
import { nextUpgradeCost, profitPerCycle } from "../economy/formulas.js";
import { EVENT_PROFIT_PERCENT, weekendEvent } from "../economy/events.js";
import { activeLiveEvent, liveEventForState, type LiveEventSummary } from "./live-boost.js";
import { OFFLINE_CAP_MS, settle } from "../economy/offline.js";
import {
  DOUBLE_FACTOR,
  type SpeedContext,
  doubleActive,
  effectiveCycleMs,
  speedPercentAt,
  workBetween,
} from "../economy/speed.js";
import type { CommandContext, CommandResult } from "../lib/idempotency.js";
import { track } from "./analytics.js";
import { autoCollectActive, vipUntil } from "./entitlements.js";
import { trackMission } from "./missions.js";
import { weekBounds } from "../lib/time.js";
import { addEvoStars, ensureProgress, type MapProgress } from "./progress.js";
import { applyCoins, applyGems, type LockedWallet } from "./wallet.js";

// Ciclo manual: ao terminar, o negócio fica parado com 1 ciclo pronto até o jogador
// coletar; a coleta credita e já inicia o próximo ciclo.
// Ajudante (gerente da doc) — ADR 0006: no mapa aberto o negócio continua manual; quando o
// jogador sai do mapa (ou fecha o jogo) ele passa a produzir AFK, até 4h (economy/offline.ts),
// e o servidor paga ao voltar ao mapa (POST /presence). Auto-coleta no mapa aberto é item da
// Loja (players.auto_collect).

/** Presença vale enquanto o jogo manda sinal (a cada ~15 s); depois disso conta como fora. */
export const PRESENCE_TIMEOUT_MS = 45_000;

type Reader = Db | Tx;

export interface BusinessView {
  slug: string;
  name: string;
  sortOrder: number;
  district: string;
  cost: string;
  /** Ciclo efetivo (com aceleradores), em segundos — pode ter casas decimais. */
  cycleSeconds: number;
  /** Ciclo do catálogo e velocidade total em % (100 = normal; ADR 0013). */
  baseCycleSeconds: number;
  speedPercent: number;
  owned: boolean;
  level: number;
  maxLevel: number;
  profitPerCycle: string;
  nextUpgradeCost: string | null;
  cycleStartedAt: string | null;
  cycleEndsAt: string | null;
  ready: boolean;
  secondsRemaining: number;
  /** Ajudante contratado. */
  managed: boolean;
  /** Produzindo sozinho agora (AFK fora do mapa, ou auto-coleta da Loja): sem bolha. */
  automatic: boolean;
  managerCost: string;
  /** Automático: lucro já produzido e ainda não liquidado (estimativa de leitura). */
  pendingAmount: string;
  /** Evolução 1–5 (0 = não comprado), nível da próxima e multiplicador de lucro (ADR 0035). */
  evolution: number;
  nextEvolutionLevel: number | null;
  /** Ajudante: especialidade, nível (0–10), preço do próximo nível e bônus atuais. */
  helper: {
    kind: string;
    level: number;
    maxLevel: number;
    nextCost: string | null;
    profitPercent: number;
    speedPoints: number;
    offlineHours: number;
  };
}

export interface DistrictView {
  id: string;
  unlocked: boolean;
  /** Distrito que precisa estar todo no nível máximo (ADR 0035), ou null. */
  requires: string | null;
  /** Andamento do mapa: negócios, quantos no nível máximo e estrelas de evolução. */
  total: number;
  owned: number;
  maxed: number;
  stars: number;
  maxStars: number;
}

export interface PlayerStateView {
  player: {
    id: string;
    displayName: string;
    tutorialCompleted: boolean;
    currentDistrict: string | null;
    autoCollect: boolean;
    autoCollectUntil: string | null;
    vipUntil: string | null;
    /** Pode trocar o nome (só uma vez). */
    canChangeName: boolean;
    /** Estrelas de prestígio e bônus de lucro em % (ADR 0011). */
    prestigeStars: number;
    prestigeBonusPercent: number;
    /** Turbo 2× da Loja ativo até (ISO) ou null. */
    turboUntil: string | null;
    /** Dobro de moedas (×2 em tudo, ADR 0025) ativo até (ISO) ou null. */
    doubleUntil: string | null;
    /** Estrelas de evolução acumuladas (ranking global, ADR 0035). */
    evoStars: number;
  };
  wallet: { coins: string; gems: string };
  businesses: BusinessView[];
  districts: DistrictView[];
  /** Evento de data comemorativa ativo (ADR 0036) ou null. */
  liveEvent: LiveEventSummary | null;
  serverTime: string;
}

/** Com ajudante e fora do ciclo manual: produção liquidada pelo servidor. */
export function isAutomatic(pb: PlayerBusiness | undefined): boolean {
  return Boolean(pb?.managerUnlocked && pb.cycleStartedAt === null);
}

/** Diamantes/VIP/Turbo que aceleram a produção do jogador (ADR 0013). */
export async function speedContext(db: Reader, playerId: string, now: Date): Promise<SpeedContext> {
  const [player, vip] = await Promise.all([
    db.player.findUnique({
      where: { id: playerId },
      select: { turboFrom: true, turboUntil: true, doubleFrom: true, doubleUntil: true },
    }),
    vipUntil(db, playerId, now),
  ]);
  return {
    vipUntil: vip,
    turboFrom: player?.turboFrom ?? null,
    turboUntil: player?.turboUntil ?? null,
    doubleFrom: player?.doubleFrom ?? null,
    doubleUntil: player?.doubleUntil ?? null,
  };
}

const NO_SPEED: SpeedContext = { vipUntil: null, turboUntil: null };

/**
 * Bônus de evento deste jogador agora: mapa do fim de semana (lucro 2×, quem já entrou no
 * evento) e o evento comemorativo ativo (ADR 0036: +profitPercent em todos os mapas).
 */
export interface EventBoost {
  district: string | null;
  percent: number;
}

export async function eventDistrict(db: Reader, playerId: string, now: Date): Promise<EventBoost> {
  const ev = weekendEvent(now);
  const [row, live] = await Promise.all([
    ev
      ? db.playerEvent.findUnique({ where: { playerId_eventId: { playerId, eventId: ev.id } } })
      : null,
    activeLiveEvent(db, now),
  ]);
  return { district: row?.district ?? null, percent: live?.profitPercent ?? 0 };
}

/** Lucro por ciclo agora: fórmula + prestígio + eventos (fim de semana e data comemorativa). */
export function profitNow(
  def: BusinessDefinition,
  level: number,
  stars: number,
  boost: EventBoost | null,
  helper?: HelperSubject,
): bigint {
  let p = withHelper(profitPerCycle(def, level, stars), helper);
  if (boost?.district === def.district) p = (p * BigInt(100 + EVENT_PROFIT_PERCENT)) / 100n;
  if (boost?.percent) p = (p * BigInt(100 + boost.percent)) / 100n;
  return p;
}

/** Multiplicador do Dobro de moedas (ADR 0025) para uma coleta no instante `at`. */
function doubleMult(ctx: SpeedContext, at: Date): bigint {
  return doubleActive(ctx, at.getTime()) ? DOUBLE_FACTOR : 1n;
}

/**
 * Dos ciclos AFK liquidados agora, quantos fecharam dentro da janela do Dobro (pelo trabalho
 * feito na janela). Esses pagam em dobro; o resto paga normal.
 */
function doubledCycles(
  pb: PlayerBusiness & { business: BusinessDefinition },
  ctx: SpeedContext,
  now: Date,
  cycles: number,
): number {
  if (!ctx.doubleUntil || cycles === 0) return 0;
  const from = Math.max(
    pb.lastSettlementAt?.getTime() ?? now.getTime(),
    now.getTime() - offlineCapMs(pb),
    ctx.doubleFrom?.getTime() ?? 0,
  );
  const to = Math.min(now.getTime(), ctx.doubleUntil.getTime());
  if (to <= from) return 0;
  const work = workBetween(pb, ctx, from, to);
  return Math.min(cycles, Math.floor(work / (pb.business.cycleSeconds * 1000)));
}

/** Teto de produção offline do negócio: 4 h + o extra do ajudante noturno (ADR 0035). */
export function offlineCapMs(pb: HelperSubject): number {
  return OFFLINE_CAP_MS + helperOfflineExtraMs(pb);
}

/** Trabalho do ajudante entre dois instantes (função para settle). */
function workOf(pb: PlayerBusiness, ctx: SpeedContext) {
  return (fromMs: number, toMs: number) => workBetween(pb, ctx, fromMs, toMs);
}

function cycleStatus(
  pb: PlayerBusiness | undefined,
  cycleSeconds: number,
  now: Date,
  ctx: SpeedContext = NO_SPEED,
) {
  const speed = pb ? speedPercentAt(pb, ctx, now) : 100;
  const cycleMs = effectiveCycleMs(cycleSeconds, speed);
  if (pb && isAutomatic(pb)) {
    // Ciclo "virtual" do ajudante: posição atual dentro do ciclo, a partir da última liquidação.
    const s = settle({
      now,
      lastSettlementAt: pb.lastSettlementAt,
      carryMs: pb.carryMs,
      cycleSeconds,
      capMs: offlineCapMs(pb),
      work: workOf(pb, ctx),
    });
    // Falta (em trabalho) para fechar o ciclo, convertida para tempo real na velocidade atual.
    const remainingMs = Math.ceil(((cycleSeconds * 1000 - s.carryMs) * 100) / speed);
    const endsAt = new Date(now.getTime() + remainingMs);
    const startedAt = new Date(endsAt.getTime() - cycleMs);
    return {
      startedAt,
      endsAt,
      ready: false,
      secondsRemaining: Math.max(1, Math.ceil(remainingMs / 1000)),
      pendingCycles: s.cycles,
    };
  }
  if (!pb?.cycleStartedAt) {
    return { startedAt: null, endsAt: null, ready: false, secondsRemaining: 0, pendingCycles: 0 };
  }
  const endsAt = new Date(pb.cycleStartedAt.getTime() + cycleMs);
  const remainingMs = endsAt.getTime() - now.getTime();
  return {
    startedAt: pb.cycleStartedAt,
    endsAt,
    ready: remainingMs <= 0,
    secondsRemaining: Math.max(0, Math.ceil(remainingMs / 1000)),
    pendingCycles: 0,
  };
}

/** Estrelas de prestígio do jogador (bônus permanente de lucro — ADR 0011). */
export async function starsOf(db: Reader, playerId: string): Promise<number> {
  const p = await db.player.findUnique({
    where: { id: playerId },
    select: { prestigeStars: true },
  });
  return p?.prestigeStars ?? 0;
}

function toBusinessView(
  def: BusinessDefinition,
  pb: PlayerBusiness | undefined,
  now: Date,
  stars = 0,
  ctx: SpeedContext = NO_SPEED,
  evDistrict: EventBoost | null = null,
): BusinessView {
  const level = pb?.level ?? 1;
  const status = cycleStatus(pb, def.cycleSeconds, now, ctx);
  const speed = pb ? speedPercentAt(pb, ctx, now) : 100;
  const upgrade = pb ? nextUpgradeCost(def, level) : null;
  return {
    slug: def.slug,
    name: def.name,
    sortOrder: def.sortOrder,
    district: def.district,
    cost: def.cost.toString(),
    cycleSeconds: effectiveCycleMs(def.cycleSeconds, speed) / 1000,
    baseCycleSeconds: def.cycleSeconds,
    speedPercent: speed,
    owned: Boolean(pb),
    level: pb ? level : 0,
    maxLevel: def.maxLevel,
    // Com o Dobro ativo o jogo já mostra o valor ×2 de cada coleta.
    profitPerCycle: (
      profitNow(def, level, stars, evDistrict, pb) * doubleMult(ctx, now)
    ).toString(),
    nextUpgradeCost: upgrade === null ? null : upgrade.toString(),
    cycleStartedAt: status.startedAt?.toISOString() ?? null,
    cycleEndsAt: status.endsAt?.toISOString() ?? null,
    ready: status.ready,
    secondsRemaining: status.secondsRemaining,
    managed: pb?.managerUnlocked ?? false,
    automatic: isAutomatic(pb),
    managerCost: def.managerCost.toString(),
    pendingAmount: (
      profitNow(def, level, stars, evDistrict, pb) *
      doubleMult(ctx, now) *
      BigInt(status.pendingCycles)
    ).toString(),
    evolution: pb ? evolutionOf(level) : 0,
    nextEvolutionLevel: pb ? nextEvolutionLevel(level) : null,
    helper: helperView(def, pb),
  };
}

function helperView(def: BusinessDefinition, pb: PlayerBusiness | undefined) {
  const subject = { businessId: def.id, managerLevel: pb?.managerLevel ?? 0 };
  const level = pb?.managerUnlocked ? Math.max(1, pb.managerLevel) : 0;
  const next = level >= 1 ? helperUpgradeCost(def.managerCost, level + 1) : null;
  return {
    kind: helperKind(def.id),
    level,
    maxLevel: HELPER_MAX_LEVEL,
    nextCost: next === null ? null : next.toString(),
    profitPercent: helperProfitPercent(subject),
    speedPoints: helperSpeedPoints(subject),
    offlineHours: offlineCapMs(subject) / 3_600_000,
  };
}

export async function listBusinesses(
  db: Reader,
  playerId: string,
  now: Date,
): Promise<BusinessView[]> {
  const [defs, owned, stars, ctx, ev] = await Promise.all([
    db.businessDefinition.findMany({ orderBy: { sortOrder: "asc" } }),
    db.playerBusiness.findMany({ where: { playerId } }),
    starsOf(db, playerId),
    speedContext(db, playerId, now),
    eventDistrict(db, playerId, now),
  ]);
  const byBusiness = new Map(owned.map((pb) => [pb.businessId, pb]));
  return defs.map((def) => toBusinessView(def, byBusiness.get(def.id), now, stars, ctx, ev));
}

/** Mapa liberado quando o anterior está todo no nível máximo (ADR 0035). */
export function districtViews(maps: MapProgress[]): DistrictView[] {
  return maps.map((m) => ({
    id: m.id,
    unlocked: m.unlocked,
    requires: previousDistrict(m.id),
    total: m.total,
    owned: m.owned,
    maxed: m.maxed,
    stars: m.stars,
    maxStars: m.maxStars,
  }));
}

export async function getPlayerState(
  db: Reader,
  playerId: string,
  now: Date,
): Promise<PlayerStateView> {
  const player = await db.player.findUnique({ where: { id: playerId }, include: { wallet: true } });
  if (!player?.wallet) throw Errors.unauthorized();
  const businesses = await listBusinesses(db, playerId, now);
  const progress = await ensureProgress(db, playerId);
  return {
    player: {
      id: player.id,
      displayName: player.displayName,
      tutorialCompleted: player.tutorialCompletedAt !== null,
      currentDistrict: player.currentDistrict,
      autoCollect: await autoCollectActive(db, player, now),
      autoCollectUntil:
        player.autoCollectUntil && player.autoCollectUntil > now
          ? player.autoCollectUntil.toISOString()
          : null,
      vipUntil: (await vipUntil(db, player.id, now))?.toISOString() ?? null,
      canChangeName: player.nameChangedAt === null,
      prestigeStars: player.prestigeStars,
      prestigeBonusPercent: bonusPercent(player.prestigeStars),
      turboUntil:
        player.turboUntil && player.turboUntil > now ? player.turboUntil.toISOString() : null,
      doubleUntil:
        player.doubleUntil && player.doubleUntil > now ? player.doubleUntil.toISOString() : null,
      evoStars: progress.evoStars,
    },
    wallet: { coins: player.wallet.coins.toString(), gems: player.wallet.gems.toString() },
    businesses,
    districts: districtViews(progress.maps),
    liveEvent: await liveEventForState(db, now),
    serverTime: now.toISOString(),
  };
}

async function findDefinition(tx: Tx, slug: string): Promise<BusinessDefinition> {
  const def = await tx.businessDefinition.findUnique({ where: { slug } });
  if (!def) throw Errors.businessNotFound(slug);
  return def;
}

export function purchaseBusiness(slug: string, now: Date) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    const def = await findDefinition(tx, slug);
    const existing = await tx.playerBusiness.findUnique({
      where: { playerId_businessId: { playerId: wallet.playerId, businessId: def.id } },
    });
    if (existing) throw Errors.businessAlreadyOwned(slug);

    const requires = previousDistrict(def.district);
    if (requires) {
      const { open } = await ensureProgress(tx, wallet.playerId);
      if (!open.has(def.district as District)) throw Errors.districtLocked(def.district, requires);
    }

    const current = await settleLive(tx, wallet, now, `${idempotencyKey}:live`);
    await applyCoins(tx, current, -def.cost, `business_purchase:${slug}`, idempotencyKey, now);
    await tx.playerBusiness.create({
      data: {
        playerId: wallet.playerId,
        businessId: def.id,
        level: 1,
        cycleStartedAt: now,
        lastSettlementAt: now,
      },
    });
    await addEvoStars(tx, wallet.playerId, 1, now);
    await trackMission(tx, wallet.playerId, "purchase_count", 1n, now);
    await track(tx, wallet.playerId, "business_purchased", { business: slug });

    return {
      statusCode: 201,
      body: { purchased: slug, state: await getPlayerState(tx, wallet.playerId, now) },
    };
  };
}

/**
 * Sobe um negócio até `times` níveis enquanto houver saldo, numa transação já aberta: paga antes
 * o que ele produziu sozinho (no nível antigo), cobra nível a nível, soma estrelas e o diamante
 * de cada evolução. `strict`: o 1º nível precisa caber (senão INSUFFICIENT_FUNDS); sem ele, para
 * no primeiro que não couber, sem erro.
 */
async function raiseLevel(
  tx: Tx,
  wallet: LockedWallet,
  def: BusinessDefinition,
  fromLevel: number,
  times: number,
  key: string,
  now: Date,
  strict: boolean,
): Promise<{ wallet: LockedWallet; level: number; done: number; gemsEarned: bigint }> {
  const where = { playerId_businessId: { playerId: wallet.playerId, businessId: def.id } };
  let current = wallet;
  if (isAutomatic(await tx.playerBusiness.findUniqueOrThrow({ where }))) {
    current = (await settleAutomatic(tx, current, now, `${key}:settle`, { businessId: def.id }))
      .wallet;
  }
  let level = fromLevel;
  let done = 0;
  for (let i = 0; i < times; i++) {
    const cost = nextUpgradeCost(def, level);
    if (cost === null) break;
    if ((i > 0 || !strict) && current.coins < cost) break;
    current = await applyCoins(
      tx,
      current,
      -cost,
      `business_upgrade:${def.slug}:${level + 1}`,
      i === 0 ? key : `${key}:${i}`,
      now,
    );
    level += 1;
    done += 1;
  }
  if (done === 0) return { wallet: current, level, done, gemsEarned: 0n };
  await tx.playerBusiness.update({ where, data: { level } });
  const evolved = evolutionOf(level) - evolutionOf(fromLevel);
  await addEvoStars(tx, wallet.playerId, evolved, now);
  // 1 diamante por evolução (cada uma paga uma vez: o nível nunca volta, só com a venda do império).
  const gemsEarned = BigInt(evolved) * EVOLUTION_GEMS;
  if (gemsEarned > 0n) {
    current = await applyGems(
      tx,
      current,
      gemsEarned,
      `evolution:${def.slug}:${level}`,
      `${key}:evo`,
      now,
    );
  }
  await trackMission(tx, wallet.playerId, "evolve_count", BigInt(evolved), now);
  await trackMission(tx, wallet.playerId, "upgrade_count", BigInt(done), now);
  await track(tx, wallet.playerId, "business_upgraded", {
    business: def.slug,
    level,
    levels: done,
  });
  return { wallet: current, level, done, gemsEarned };
}

export function upgradeBusiness(slug: string, now: Date, times = 1) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    const def = await findDefinition(tx, slug);
    const pb = await tx.playerBusiness.findUnique({
      where: { playerId_businessId: { playerId: wallet.playerId, businessId: def.id } },
    });
    if (!pb) throw Errors.businessNotOwned(slug);
    if (nextUpgradeCost(def, pb.level) === null) throw Errors.maxLevel(slug);

    const current = await settleLive(tx, wallet, now, `${idempotencyKey}:live`);
    const r = await raiseLevel(tx, current, def, pb.level, times, idempotencyKey, now, true);
    return {
      statusCode: 200,
      body: {
        upgraded: slug,
        level: r.level,
        levels: r.done,
        gemsEarned: Number(r.gemsEarned),
        state: await getPlayerState(tx, wallet.playerId, now),
      },
    };
  };
}

/**
 * Evoluções em lote com nível-alvo (jogo 1.2.1+): "deixe cada negócio pelo menos no nível N".
 * Um pedido só para todos os toques rápidos, e repetir é seguro — o que já está no alvo é
 * ignorado. O jogo grava os alvos no aparelho e reenvia ao reabrir, então fechar o jogo logo
 * depois de evoluir não perde nada. Sem erro por saldo: sobe o que couber.
 */
export function upgradeBusinessesTo(items: { slug: string; level: number }[], now: Date) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    let current = await settleLive(tx, wallet, now, `${idempotencyKey}:live`);
    const applied: { slug: string; level: number; levels: number }[] = [];
    let gems = 0n;
    for (const item of items) {
      const def = await tx.businessDefinition.findUnique({ where: { slug: item.slug } });
      if (!def) continue;
      const pb = await tx.playerBusiness.findUnique({
        where: { playerId_businessId: { playerId: wallet.playerId, businessId: def.id } },
      });
      if (!pb) continue;
      const times = Math.min(item.level, def.maxLevel) - pb.level;
      if (times <= 0) {
        applied.push({ slug: item.slug, level: pb.level, levels: 0 });
        continue;
      }
      const r = await raiseLevel(
        tx,
        current,
        def,
        pb.level,
        times,
        `${idempotencyKey}:${def.id}`,
        now,
        false,
      );
      current = r.wallet;
      gems += r.gemsEarned;
      applied.push({ slug: item.slug, level: r.level, levels: r.done });
    }
    return {
      statusCode: 200,
      body: {
        applied,
        gemsEarned: Number(gems),
        state: await getPlayerState(tx, wallet.playerId, now),
      },
    };
  };
}

/** Coleta um negócio (slug) ou todos os prontos (slug ausente). */
export function collectProduction(slug: string | undefined, now: Date) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    const all = await tx.playerBusiness.findMany({
      where: { playerId: wallet.playerId, ...(slug ? { business: { slug } } : {}) },
      include: { business: true },
    });
    if (slug && all.length === 0) {
      await findDefinition(tx, slug); // 404 se o slug não existe
      throw Errors.businessNotOwned(slug);
    }
    if (slug && isAutomatic(all[0])) throw Errors.managerActive(slug);
    const owned = all.filter((pb) => !isAutomatic(pb));

    const ctx = await speedContext(tx, wallet.playerId, now);
    const ready = owned.filter((pb) => cycleStatus(pb, pb.business.cycleSeconds, now, ctx).ready);
    if (ready.length === 0) {
      const first = owned[0];
      if (slug && first) {
        const status = cycleStatus(first, first.business.cycleSeconds, now, ctx);
        throw Errors.notReady(slug, status.secondsRemaining);
      }
      throw Errors.nothingToCollect();
    }

    const stars = await starsOf(tx, wallet.playerId);
    const ev = await eventDistrict(tx, wallet.playerId, now);
    const collected = ready.map((pb) => ({
      slug: pb.business.slug,
      amount: profitNow(pb.business, pb.level, stars, ev, pb) * doubleMult(ctx, now),
    }));
    const total = collected.reduce((sum, c) => sum + c.amount, 0n);

    if (total > 0n) {
      await applyCoins(tx, wallet, total, "production_collect", idempotencyKey, now);
    }
    await tx.playerBusiness.updateMany({
      where: {
        playerId: wallet.playerId,
        businessId: { in: ready.map((pb) => pb.businessId) },
      },
      data: { cycleStartedAt: now, lastSettlementAt: now },
    });
    await trackMission(tx, wallet.playerId, "collect_count", 1n, now);
    await trackMission(tx, wallet.playerId, "coins_earned", total, now);
    await track(tx, wallet.playerId, "production_collected", {
      businesses: collected.length,
      total: total.toString(),
    });

    return {
      statusCode: 200,
      body: {
        collected: collected.map((c) => ({ slug: c.slug, amount: c.amount.toString() })),
        total: total.toString(),
        state: await getPlayerState(tx, wallet.playerId, now),
      },
    };
  };
}

export interface SettledItem {
  slug: string;
  cycles: number;
  amount: string;
}

/**
 * Liquida negócios em produção automática (filtrados por mapa e/ou negócio): credita os
 * ciclos completos (teto de 4h) e guarda a sobra. Usa a carteira já travada.
 */
async function settleAutomatic(
  tx: Tx,
  wallet: LockedWallet,
  now: Date,
  ledgerKey: string,
  filter: { district?: string; businessId?: number } = {},
): Promise<{
  wallet: LockedWallet;
  items: SettledItem[];
  total: bigint;
  elapsedMs: number;
  capped: boolean;
}> {
  const automatic = await tx.playerBusiness.findMany({
    where: {
      playerId: wallet.playerId,
      managerUnlocked: true,
      cycleStartedAt: null,
      ...(filter.businessId ? { businessId: filter.businessId } : {}),
      ...(filter.district ? { business: { district: filter.district } } : {}),
    },
    include: { business: true },
  });
  const stars = automatic.length > 0 ? await starsOf(tx, wallet.playerId) : 0;
  const ctx = automatic.length > 0 ? await speedContext(tx, wallet.playerId, now) : NO_SPEED;
  const ev = automatic.length > 0 ? await eventDistrict(tx, wallet.playerId, now) : null;
  const items: SettledItem[] = [];
  let total = 0n;
  // Produção de antes da virada da semana (ajudantes no domingo, recebida na segunda): fica na
  // semana anterior — o ranking da semana nova começa do zero para todos.
  const weekStart = weekBounds(now).start;
  let beforeWeek = 0n;
  let elapsedMs = 0;
  let capped = false;
  for (const pb of automatic) {
    const s = settle({
      now,
      lastSettlementAt: pb.lastSettlementAt,
      carryMs: pb.carryMs,
      cycleSeconds: pb.business.cycleSeconds,
      capMs: offlineCapMs(pb),
      work: workOf(pb, ctx),
    });
    const doubled = doubledCycles(pb, ctx, now, s.cycles);
    const amount = profitNow(pb.business, pb.level, stars, ev, pb) * BigInt(s.cycles + doubled);
    total += amount;
    if (amount > 0n && pb.lastSettlementAt < weekStart) {
      const span = now.getTime() - pb.lastSettlementAt.getTime();
      const share = Math.min(1, (weekStart.getTime() - pb.lastSettlementAt.getTime()) / span);
      beforeWeek += (amount * BigInt(Math.round(share * 1_000_000))) / 1_000_000n;
    }
    elapsedMs = Math.max(elapsedMs, s.elapsedMs);
    capped ||= s.capped;
    if (s.cycles > 0) {
      items.push({ slug: pb.business.slug, cycles: s.cycles, amount: amount.toString() });
    } else if (!s.capped) {
      // Nada fechou: manter lastSettlementAt/carry dá o mesmo resultado na próxima liquidação
      // (com auto-coleta, todos os mapas são liquidados a cada ~15 s) e poupa escrita no banco.
      continue;
    }
    await tx.playerBusiness.update({
      where: { playerId_businessId: { playerId: pb.playerId, businessId: pb.businessId } },
      data: { lastSettlementAt: now, carryMs: s.carryMs },
    });
  }
  let updated = wallet;
  if (beforeWeek > 0n) {
    const lastWeek = new Date(weekStart.getTime() - 1);
    updated = await applyCoins(
      tx,
      updated,
      beforeWeek,
      "production_auto",
      `${ledgerKey}:prev`,
      lastWeek,
    );
  }
  if (total - beforeWeek > 0n) {
    updated = await applyCoins(tx, updated, total - beforeWeek, "production_auto", ledgerKey, now);
  }
  return { wallet: updated, items, total, elapsedMs, capped };
}

/**
 * Auto-coleta: o jogo mostra cada ciclo dos ajudantes na hora em que termina. Antes de gastar
 * moedas (comprar, melhorar, contratar), o servidor paga os ciclos já completos de TODOS os
 * mapas (a auto-coleta vale em todas as cidades) — o saldo que o jogador vê é o que o servidor usa.
 */
async function settleLive(
  tx: Tx,
  wallet: LockedWallet,
  now: Date,
  ledgerKey: string,
): Promise<LockedWallet> {
  const player = await tx.player.findUniqueOrThrow({ where: { id: wallet.playerId } });
  if (!player.currentDistrict || !freshPresence(player, now)) return wallet;
  if (!(await autoCollectActive(tx, player, now))) return wallet;
  return (await settleAutomatic(tx, wallet, now, ledgerKey)).wallet;
}

/** Negócios com ajudante de um mapa saem do modo manual e passam a produzir AFK desde `at`. */
async function startAfk(tx: Tx, playerId: string, district: string, at: Date): Promise<void> {
  const manual = await tx.playerBusiness.findMany({
    where: {
      playerId,
      managerUnlocked: true,
      cycleStartedAt: { not: null },
      business: { district },
    },
    include: { business: true },
  });
  const ctx = manual.length > 0 ? await speedContext(tx, playerId, at) : NO_SPEED;
  for (const pb of manual) {
    const cycleMs = pb.business.cycleSeconds * 1000;
    // Andamento do ciclo manual vira "trabalho" (ms do ciclo base) na velocidade atual.
    const progress =
      ((at.getTime() - (pb.cycleStartedAt as Date).getTime()) * speedPercentAt(pb, ctx, at)) / 100;
    await tx.playerBusiness.update({
      where: { playerId_businessId: { playerId, businessId: pb.businessId } },
      data: {
        cycleStartedAt: null,
        lastSettlementAt: at,
        carryMs: Math.min(Math.max(Math.floor(progress), 0), cycleMs),
      },
    });
  }
}

/** Ao voltar ao mapa (já liquidado), os negócios automáticos retomam o ciclo manual. */
async function resumeManual(tx: Tx, playerId: string, district: string, now: Date) {
  const automatic = await tx.playerBusiness.findMany({
    where: { playerId, managerUnlocked: true, cycleStartedAt: null, business: { district } },
  });
  const ctx = automatic.length > 0 ? await speedContext(tx, playerId, now) : NO_SPEED;
  for (const pb of automatic) {
    const realCarry = Math.floor((pb.carryMs * 100) / speedPercentAt(pb, ctx, now));
    await tx.playerBusiness.update({
      where: { playerId_businessId: { playerId, businessId: pb.businessId } },
      // Continua de onde o ciclo AFK parou (a sobra vira andamento do ciclo manual).
      data: { cycleStartedAt: new Date(now.getTime() - realCarry), carryMs: 0 },
    });
  }
}

function freshPresence(
  player: { currentDistrict: string | null; lastSeenAt: Date | null },
  now: Date,
) {
  return (
    player.currentDistrict !== null &&
    player.lastSeenAt !== null &&
    now.getTime() - player.lastSeenAt.getTime() <= PRESENCE_TIMEOUT_MS
  );
}

/**
 * Presença por mapa (ADR 0006). O jogo chama ao abrir, ao trocar de mapa e a cada ~15 s.
 * - Saindo de um mapa (ou sem sinal há mais de 45 s): os negócios com ajudante dele passam a
 *   produzir AFK desde o momento em que o jogador saiu (último sinal).
 * - Entrando num mapa: paga o AFK acumulado dele (teto 4h) e, sem auto-coleta, volta ao manual.
 * - Ficando no mesmo mapa com auto-coleta (Loja): liquida a produção desse mapa.
 */
export function enterDistrict(district: string, now: Date) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    if (!(DISTRICTS as readonly string[]).includes(district))
      throw Errors.districtNotFound(district);
    const player = await tx.player.findUniqueOrThrow({ where: { id: wallet.playerId } });
    const fresh = freshPresence(player, now);
    const autoCollect = await autoCollectActive(tx, player, now);
    const stayed = fresh && player.currentDistrict === district;
    const leftAt = fresh ? now : (player.lastSeenAt ?? now);

    if (player.currentDistrict && !stayed) {
      await startAfk(tx, player.id, player.currentDistrict, leftAt);
    }
    let result = {
      wallet,
      items: [] as SettledItem[],
      total: 0n,
      elapsedMs: 0,
      capped: false,
    };
    if (!stayed || autoCollect) {
      if (autoCollect) await startAfk(tx, player.id, district, now);
      // Paga TODOS os mapas (não só o aberto) quando:
      //  - há auto-coleta (Loja ou VIP): todas as cidades rendem enquanto o jogador joga, sem
      //    bater no teto de 4h das cidades fechadas;
      //  - é uma sessão nova (abriu o jogo): o resumo offline mostra os ajudantes de todas as
      //    cidades, em vez de só a do mapa em que o jogo abriu.
      const everywhere = autoCollect || !fresh;
      result = await settleAutomatic(
        tx,
        wallet,
        now,
        idempotencyKey,
        everywhere ? {} : { district },
      );
      if (!autoCollect) await resumeManual(tx, player.id, district, now);
    }
    // Guarda o AFK pago ao voltar ao mapa: o anúncio "dobrar ganhos" pode pagá-lo de novo, uma vez.
    const returnedWithAfk = !stayed && result.total > 0n;
    await tx.player.update({
      where: { id: player.id },
      data: {
        currentDistrict: district,
        lastSeenAt: now,
        ...(returnedWithAfk
          ? { lastAfkTotal: result.total, lastAfkAt: now, lastAfkDoubled: false }
          : {}),
      },
    });
    if (result.total > 0n) {
      await trackMission(tx, player.id, "afk_collect", 1n, now);
      await trackMission(tx, player.id, "coins_earned", result.total, now);
    }
    if (!stayed && district === "cidade")
      await trackMission(tx, player.id, "visit_cidade", 1n, now);
    // Sem sinal recente = o jogador abriu o jogo (ou voltou do segundo plano): nova sessão.
    if (!fresh) await track(tx, player.id, "session_started", { district });

    return {
      statusCode: 200,
      body: {
        district,
        returned: !stayed,
        settled: result.items,
        total: result.total.toString(),
        elapsedSeconds: Math.floor(result.elapsedMs / 1000),
        capped: result.capped,
        capSeconds: OFFLINE_CAP_MS / 1000,
        state: await getPlayerState(tx, wallet.playerId, now),
      },
    };
  };
}

/**
 * Contrata o ajudante. No mapa aberto (sem auto-coleta) o negócio segue manual e o ajudante
 * passa a produzir quando o jogador sair; fora do mapa ele já começa a produzir AFK agora.
 */
export function hireManager(slug: string, now: Date) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    const def = await findDefinition(tx, slug);
    const where = { playerId_businessId: { playerId: wallet.playerId, businessId: def.id } };
    const pb = await tx.playerBusiness.findUnique({ where });
    if (!pb) throw Errors.businessNotOwned(slug);
    if (pb.managerUnlocked) throw Errors.managerAlreadyHired(slug);

    const current = await settleLive(tx, wallet, now, `${idempotencyKey}:live`);
    await applyCoins(tx, current, -def.managerCost, `manager_hire:${slug}`, idempotencyKey, now);
    await tx.playerBusiness.update({ where, data: { managerUnlocked: true, managerLevel: 1 } });
    await trackMission(tx, wallet.playerId, "hire_count", 1n, now);
    await track(tx, wallet.playerId, "manager_hired", { business: slug });

    const player = await tx.player.findUniqueOrThrow({ where: { id: wallet.playerId } });
    const present = freshPresence(player, now) && player.currentDistrict === def.district;
    if (!present || (await autoCollectActive(tx, player, now))) {
      await startAfk(tx, player.id, def.district, now);
    }

    return {
      statusCode: 200,
      body: { hired: slug, state: await getPlayerState(tx, wallet.playerId, now) },
    };
  };
}

/** Marca o tutorial como concluído (idempotente; não mexe em saldo). */
export async function completeTutorial(db: Db, playerId: string, now: Date): Promise<void> {
  const r = await db.player.updateMany({
    where: { id: playerId, tutorialCompletedAt: null },
    data: { tutorialCompletedAt: now },
  });
  if (r.count === 1) await track(db, playerId, "tutorial_completed");
}

/**
 * Evolui o ajudante um nível (2–10): reforça a especialidade dele (ADR 0035). O que o negócio já
 * produziu sozinho é pago antes, com o bônus antigo.
 */
export function upgradeManager(slug: string, now: Date) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    const def = await findDefinition(tx, slug);
    const where = { playerId_businessId: { playerId: wallet.playerId, businessId: def.id } };
    const pb = await tx.playerBusiness.findUnique({ where });
    if (!pb) throw Errors.businessNotOwned(slug);
    if (!pb.managerUnlocked) throw Errors.managerNotHired(slug);
    const level = Math.max(1, pb.managerLevel);
    const cost = helperUpgradeCost(def.managerCost, level + 1);
    if (cost === null) throw Errors.managerMaxLevel(slug);

    let current = await settleLive(tx, wallet, now, `${idempotencyKey}:live`);
    if (isAutomatic(await tx.playerBusiness.findUniqueOrThrow({ where }))) {
      current = (
        await settleAutomatic(tx, current, now, `${idempotencyKey}:settle`, { businessId: def.id })
      ).wallet;
    }
    await applyCoins(
      tx,
      current,
      -cost,
      `manager_upgrade:${slug}:${level + 1}`,
      idempotencyKey,
      now,
    );
    await tx.playerBusiness.update({ where, data: { managerLevel: level + 1 } });
    await trackMission(tx, wallet.playerId, "helper_upgrade", 1n, now);
    await track(tx, wallet.playerId, "manager_upgraded", { business: slug, level: level + 1 });
    return {
      statusCode: 200,
      body: {
        upgraded: slug,
        helperLevel: level + 1,
        state: await getPlayerState(tx, wallet.playerId, now),
      },
    };
  };
}
