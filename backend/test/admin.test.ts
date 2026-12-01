import { afterEach, describe, expect, it } from "vitest";
import {
  ADMIN_TOKEN,
  createTestContext,
  get,
  key,
  newGuest,
  post,
  type TestContext,
} from "./helpers.js";

// Painel admin (ADR 0021): visão geral do jogo atual, economia, ranking e moderação de nomes.

let ctx: TestContext;
const auth = { authorization: `Bearer ${ADMIN_TOKEN}` };
const admin = (method: "GET" | "POST", url: string) =>
  ctx.app.inject({ method, url: `/api/admin${url}`, headers: auth });

afterEach(async () => {
  await ctx?.close();
});

describe("painel admin", () => {
  it("visão geral traz funil por mapa, retenção, reforços e denúncias abertas", async () => {
    ctx = await createTestContext();
    const g = await newGuest(ctx.app);
    await post(ctx.app, g, "/businesses/purchase", { businessSlug: "agua" });
    const o = (await admin("GET", "/overview")).json();
    expect(o).toMatchObject({ players: 1, openReports: 0, weekendEvent: null });
    expect(o.mapFunnel).toHaveLength(25);
    expect(o.mapFunnel[0]).toEqual({ district: "praia", players: 1 });
    expect(o.prestige).toEqual({ players: 0, sales: 0, stars: 0 });
    expect(o.boosts).toEqual({ autoCollect: 0, turbo: 0, vip: 0 });
    expect(o.today).toMatchObject({ missionsClaimed: 0, gemsSpent: "0" });
  });

  it("economia lista os 294 negócios com donos, ajudantes e faixas visuais", async () => {
    ctx = await createTestContext();
    const g = await newGuest(ctx.app);
    await post(ctx.app, g, "/businesses/purchase", { businessSlug: "agua" });
    const e = (await admin("GET", "/economy")).json();
    expect(e.businesses).toHaveLength(294);
    expect(e.businesses[0]).toMatchObject({
      slug: "agua",
      owners: 1,
      helpers: 0,
      tiers: [1, 0, 0, 0, 0],
    });
    expect(e.flows7d.some((f: { reason: string }) => f.reason === "initial_grant")).toBe(true);
    const buy = e.flows7d.find((f: { reason: string }) => f.reason === "business_purchase");
    expect(BigInt(buy.spent)).toBeGreaterThan(0n);
    expect(buy.earned).toBe("0");
    expect(BigInt(e.circulation.coins)).toBeGreaterThanOrEqual(0n);
    expect(e.gemsDaily).toHaveLength(14);
    expect(e.gemsDaily.at(-1).day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("progresso mostra temporada, estrelas, mapas abertos, ajudantes e anúncios", async () => {
    ctx = await createTestContext();
    const g = await newGuest(ctx.app);
    await ctx.db.playerWallet.update({
      where: { playerId: g.playerId },
      data: { coins: 10n ** 9n },
    });
    await post(ctx.app, g, "/businesses/purchase", { businessSlug: "agua" });
    await post(ctx.app, g, "/businesses/upgrade", { businessSlug: "agua", times: 12 });
    await post(ctx.app, g, "/managers/hire", { businessSlug: "agua" });
    await post(ctx.app, g, "/managers/upgrade", { businessSlug: "agua" });
    const p = (await admin("GET", "/progress")).json();
    expect(p.season.top[0]).toMatchObject({ playerId: g.playerId, stars: 2, rank: 1 });
    expect(p.evolution[0]).toMatchObject({ playerId: g.playerId, stars: 2, maps: 1 });
    expect(p.unlockedMaps).toEqual([{ maps: 1, players: 1 }]);
    expect(p.helperLevels).toEqual([{ level: 2, helpers: 1 }]);
    expect(p.ads).toMatchObject({ last24h: 0, atLimit: 0 });
    expect(p.invites).toEqual({ redeemed: 0, rewarded: 0 });
    const live = (await admin("GET", "/live")).json();
    expect(live.top[0]).toMatchObject({ playerId: g.playerId, stars: 2, businesses: 1 });
    expect(live.events.some((e: { name: string }) => e.name === "business_purchased")).toBe(true);
    expect(live).toMatchObject({ online: 0 });
  });

  it("ranking mostra o top da semana e as 5 ligas", async () => {
    ctx = await createTestContext();
    const g = await newGuest(ctx.app);
    await ctx.db.walletLedger.create({
      data: {
        playerId: g.playerId,
        currency: "COINS",
        delta: 700n,
        balanceAfter: 700n,
        reason: "production_collect",
        createdAt: ctx.clock.now,
      },
    });
    const r = (await admin("GET", "/ranking")).json();
    expect(r.top[0]).toMatchObject({ playerId: g.playerId, score: "700", rank: 1 });
    expect(r.leagues.map((l: { name: string }) => l.name)).toEqual([
      "Bronze",
      "Prata",
      "Ouro",
      "Platina",
      "Diamante",
    ]);
  });

  it("moderação: lista denúncias, troca o nome pelo padrão e arquiva", async () => {
    ctx = await createTestContext();
    const target = await newGuest(ctx.app);
    await post(ctx.app, target, "/player/name", { displayName: "Nome Ruim" }, key());
    const other = await newGuest(ctx.app);
    await post(ctx.app, other, "/players/report", { playerId: target.playerId });
    const list = (await admin("GET", "/reports")).json();
    expect(list.open[0]).toMatchObject({
      playerId: target.playerId,
      displayName: "Nome Ruim",
      customName: true,
      reports: 1,
    });
    const reset = await admin("POST", `/reports/${target.playerId}/reset-name`);
    expect(reset.json().displayName).toMatch(/^Empreendedor \d{4}$/);
    expect((await admin("GET", "/reports")).json()).toMatchObject({ open: [], resolved: 1 });

    // Arquivar sem trocar o nome.
    const third = await newGuest(ctx.app);
    await post(ctx.app, third, "/players/report", { playerId: other.playerId });
    expect((await admin("POST", `/reports/${other.playerId}/dismiss`)).json().dismissed).toBe(1);
    const detail = (await admin("GET", `/players/${target.playerId}`)).json();
    expect(detail).toMatchObject({ nameChanged: true, openReports: 0, prestige: { stars: 0 } });
    expect(detail.code).toBe(target.playerId.slice(0, 8).toUpperCase());
  });

  it("marca e desmarca conta da equipe (fora do ranking)", async () => {
    ctx = await createTestContext();
    const g = await newGuest(ctx.app);
    expect((await admin("GET", `/players/${g.playerId}`)).json().staff).toBe(false);
    expect((await admin("POST", `/players/${g.playerId}/staff`)).json()).toEqual({
      playerId: g.playerId,
      staff: true,
    });
    expect((await admin("GET", `/players/${g.playerId}`)).json().staff).toBe(true);
    expect((await get(ctx.app, g, "/leaderboard")).json().staff).toBe(true);
    await admin("POST", `/players/${g.playerId}/unstaff`);
    expect((await admin("GET", "/players")).json().players[0].staff).toBe(false);
    const missing = await admin("POST", "/players/00000000-0000-4000-8000-000000000000/staff");
    expect(missing.statusCode).toBe(404);
  });
});
