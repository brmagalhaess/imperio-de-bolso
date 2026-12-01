import type { Db, Tx } from "../db/prisma.js";
import { AppError } from "../errors.js";
import { niceRound } from "../economy/missions.js";
import { LIVE_TIER_GEMS, LIVE_TIER_HOURS, nextWindows, THEMES } from "../economy/seasonal.js";
import type { CommandContext, CommandResult } from "../lib/idempotency.js";
import { track } from "./analytics.js";
import { getPlayerState } from "./game.js";
import { activeLiveEvent, liveEventSummary } from "./live-boost.js";
import { earnedBetween, eventCountFrom, incomePerSecond } from "./retention.js";
import { applyGems } from "./wallet.js";

// Eventos de datas comemorativas (ADR 0036): o titular liga no painel; durante o evento todos
// os mapas rendem mais (`profitPercent`, aplicado em game.ts) e há 3 metas de faturamento com
// diamantes. O jogo enfeita as cidades com a arte do tema (baixada do site) e um efeito animado.

type Reader = Db | Tx;

function targets(incomePerHour: bigint): bigint[] {
  return LIVE_TIER_HOURS.map((h) => niceRound(Number(incomePerHour) * h));
}

/** Evento comemorativo do jogador: entra na primeira consulta (renda por hora fica fixa). */
export async function getLiveEvent(db: Db, playerId: string, now: Date) {
  const ev = await activeLiveEvent(db, now);
  if (!ev) return { active: false as const, serverTime: now.toISOString() };
  let row = await db.playerLiveEvent.findUnique({
    where: { playerId_eventId: { playerId, eventId: ev.id } },
  });
  if (!row) {
    const perHour = BigInt(
      Math.max(1_000, Math.round((await incomePerSecond(db, playerId, now)) * 3600)),
    );
    await db.playerLiveEvent.createMany({
      data: [{ playerId, eventId: ev.id, incomePerHour: perHour }],
      skipDuplicates: true,
    });
    row = await db.playerLiveEvent.findUniqueOrThrow({
      where: { playerId_eventId: { playerId, eventId: ev.id } },
    });
  }
  const from = await eventCountFrom(db, playerId, ev.startsAt, ev.endsAt);
  const progress = await earnedBetween(db, playerId, from, ev.endsAt);
  const goals = targets(row.incomePerHour);
  return {
    active: true as const,
    ...liveEventSummary(ev),
    progress: progress.toString(),
    tiers: goals.map((target, i) => ({
      target: target.toString(),
      gems: LIVE_TIER_GEMS[i]!,
      completed: progress >= target,
      claimed: row.claimed > i,
    })),
    serverTime: now.toISOString(),
  };
}

/** Resgata a próxima meta cumprida (uma por pedido, em ordem). */
export function claimLiveEvent(now: Date) {
  return async ({ tx, wallet, idempotencyKey }: CommandContext): Promise<CommandResult> => {
    const ev = await activeLiveEvent(tx, now);
    const row = ev
      ? await tx.playerLiveEvent.findUnique({
          where: { playerId_eventId: { playerId: wallet.playerId, eventId: ev.id } },
        })
      : null;
    if (!ev || !row) throw new AppError(409, "EVENT_NOT_ACTIVE", "Nenhum evento agora");
    const goals = targets(row.incomePerHour);
    if (row.claimed >= goals.length) {
      throw new AppError(409, "EVENT_ALREADY_CLAIMED", "Todas as metas já foram resgatadas");
    }
    const from = await eventCountFrom(tx, wallet.playerId, ev.startsAt, ev.endsAt);
    const progress = await earnedBetween(tx, wallet.playerId, from, ev.endsAt);
    if (progress < goals[row.claimed]!) {
      throw new AppError(409, "EVENT_GOAL_NOT_REACHED", "Meta do evento ainda não alcançada");
    }
    const gems = LIVE_TIER_GEMS[row.claimed]!;
    await applyGems(
      tx,
      wallet,
      BigInt(gems),
      `event:${ev.id}:${row.claimed + 1}`,
      idempotencyKey,
      now,
    );
    await tx.playerLiveEvent.update({
      where: { playerId_eventId: { playerId: wallet.playerId, eventId: ev.id } },
      data: { claimed: row.claimed + 1 },
    });
    await track(tx, wallet.playerId, "live_event_claimed", { event: ev.id, tier: row.claimed + 1 });
    return {
      statusCode: 200,
      body: {
        claimed: ev.id,
        tier: row.claimed + 1,
        gems,
        state: await getPlayerState(tx, wallet.playerId, now),
      },
    };
  };
}

// --- Painel admin ----------------------------------------------------------------------------

/** Calendário com lembretes: cada tema, a próxima janela sugerida e se já está agendado. */
export async function adminCalendar(db: Db, now: Date) {
  const events = await db.liveEvent.findMany({
    where: { endsAt: { gt: new Date(now.getTime() - 120 * 86_400_000) } },
    orderBy: { startsAt: "asc" },
  });
  const counts = await db.playerLiveEvent.groupBy({
    by: ["eventId"],
    where: { player: { staff: false } },
    _count: { _all: true },
    _sum: { claimed: true },
  });
  const byEvent = new Map(counts.map((c) => [c.eventId, c]));
  const DAY = 86_400_000;
  const calendar = nextWindows(now).map(({ theme, start, end }) => {
    const scheduled = events.find(
      (e) => e.theme === theme.id && e.endsAt > start && e.startsAt < end,
    );
    const days = Math.ceil((start.getTime() - now.getTime()) / DAY);
    let status: "ativo" | "agendado" | "atrasado" | "lembrete" | "futuro";
    if (scheduled)
      status = scheduled.startsAt <= now && scheduled.endsAt > now ? "ativo" : "agendado";
    else if (start <= now) status = "atrasado";
    else if (days <= 14) status = "lembrete";
    else status = "futuro";
    return {
      theme: theme.id,
      title: theme.title,
      emoji: theme.emoji,
      color: theme.color,
      effect: theme.effect,
      hasArt: theme.art !== null,
      profitPercent: theme.profitPercent,
      suggestedStart: start.toISOString(),
      suggestedEnd: end.toISOString(),
      daysUntil: days,
      status,
      eventId: scheduled?.id ?? null,
    };
  });
  return {
    calendar,
    events: events.map((e) => {
      const c = byEvent.get(e.id);
      return {
        id: e.id,
        theme: e.theme,
        title: THEMES.get(e.theme)?.title ?? e.theme,
        emoji: THEMES.get(e.theme)?.emoji ?? "🎉",
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt.toISOString(),
        profitPercent: e.profitPercent,
        state: e.startsAt > now ? "agendado" : e.endsAt > now ? "ativo" : "encerrado",
        players: c?._count._all ?? 0,
        claims: c?._sum.claimed ?? 0,
      };
    }),
    serverTime: now.toISOString(),
  };
}

/** Agenda (ou liga já) um evento. Não pode sobrepor outro evento comemorativo. */
export async function createLiveEvent(
  db: Db,
  input: { theme: string; startsAt: Date; endsAt: Date; profitPercent?: number },
  now: Date,
) {
  const theme = THEMES.get(input.theme);
  if (!theme) throw new AppError(400, "EVENT_THEME_UNKNOWN", "Tema de evento desconhecido");
  const startsAt = input.startsAt < now ? now : input.startsAt;
  if (input.endsAt <= startsAt) {
    throw new AppError(400, "EVENT_DATES_INVALID", "O fim precisa ser depois do início");
  }
  const clash = await db.liveEvent.findFirst({
    where: { startsAt: { lt: input.endsAt }, endsAt: { gt: startsAt } },
  });
  if (clash) {
    throw new AppError(409, "EVENT_OVERLAP", `Já existe um evento nesse período (${clash.id})`);
  }
  const id = `${theme.id}-${startsAt.toISOString().slice(0, 10)}`;
  return db.liveEvent.create({
    data: {
      id,
      theme: theme.id,
      startsAt,
      endsAt: input.endsAt,
      profitPercent: input.profitPercent ?? theme.profitPercent,
    },
  });
}

/** Encerra agora (ativo) ou cancela (ainda não começou). */
export async function endLiveEvent(db: Db, id: string, now: Date) {
  const ev = await db.liveEvent.findUnique({ where: { id } });
  if (!ev) throw new AppError(404, "EVENT_NOT_FOUND", "Evento não encontrado");
  if (ev.endsAt <= now) return { id, state: "encerrado" as const };
  if (ev.startsAt > now) {
    await db.liveEvent.delete({ where: { id } });
    return { id, state: "cancelado" as const };
  }
  await db.liveEvent.update({ where: { id }, data: { endsAt: now } });
  return { id, state: "encerrado" as const };
}
