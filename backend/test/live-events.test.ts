import { afterEach, describe, expect, it } from "vitest";
import { easter, nextWindows, SEASONAL_THEMES } from "../src/economy/seasonal.js";
import {
  ADMIN_TOKEN,
  createTestContext,
  get,
  newGuest,
  post,
  type TestContext,
} from "./helpers.js";

// Eventos de datas comemorativas (ADR 0036): catálogo, lembretes do painel, bônus de lucro em
// todos os mapas, metas com diamantes e encerramento pelo painel.

let ctx: TestContext;
const auth = { authorization: `Bearer ${ADMIN_TOKEN}` };
const admin = (method: "GET" | "POST", url: string, payload?: object) =>
  ctx.app.inject({ method, url: `/api/admin${url}`, headers: auth, payload });

afterEach(async () => {
  await ctx?.close();
});

describe("catálogo de datas", () => {
  it("calcula Páscoa, Carnaval e a ordem das próximas janelas", () => {
    expect(easter(2027)).toEqual({ month: 3, day: 28 });
    expect(easter(2026)).toEqual({ month: 4, day: 5 });
    const carnaval = SEASONAL_THEMES.find((t) => t.id === "carnaval")!.window(2027);
    // Terça de Carnaval 2027 = 9/2; a janela vai até a quinta (11/2, 00:00 de Brasília).
    expect(carnaval.end.toISOString()).toBe("2027-02-11T03:00:00.000Z");
    const list = nextWindows(new Date("2026-12-01T12:00:00Z"));
    expect(list).toHaveLength(10);
    expect(list[0]!.theme.id).toBe("natal");
    expect(list[1]!.theme.id).toBe("ano_novo");
    const bf = SEASONAL_THEMES.find((t) => t.id === "black_friday")!.window(2026);
    expect(bf.start.toISOString()).toBe("2026-11-24T03:00:00.000Z"); // sexta 27/11 − 3 dias
  });
});

describe("eventos comemorativos", () => {
  it("painel lembra, agenda, o jogo enfeita, paga metas e encerra", async () => {
    ctx = await createTestContext(); // relógio: 01/01/2026 (janela do Ano Novo)
    const g = await newGuest(ctx.app);
    await post(ctx.app, g, "/businesses/purchase", { businessSlug: "agua" });

    let cal = (await admin("GET", "/live-events")).json();
    const novo = cal.calendar.find((c: { theme: string }) => c.theme === "ano_novo");
    expect(novo).toMatchObject({ status: "atrasado", eventId: null });
    expect(cal.calendar.find((c: { theme: string }) => c.theme === "carnaval").status).toBe(
      "futuro",
    );

    const before = (await get(ctx.app, g, "/player/state")).json();
    const profit0 = BigInt(
      before.businesses.find((b: { slug: string }) => b.slug === "agua").profitPerCycle,
    );
    expect(before.liveEvent).toBeNull();

    const created = await admin("POST", "/live-events", {
      theme: "ano_novo",
      startsAt: "2025-12-26T03:00:00.000Z",
      endsAt: "2026-01-03T03:00:00.000Z",
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({ id: "ano_novo-2026-01-01", profitPercent: 50 });
    const overlap = await admin("POST", "/live-events", {
      theme: "natal",
      startsAt: "2026-01-02T03:00:00.000Z",
      endsAt: "2026-01-05T03:00:00.000Z",
    });
    expect(overlap.json().error.code).toBe("EVENT_OVERLAP");

    cal = (await admin("GET", "/live-events")).json();
    expect(cal.calendar.find((c: { theme: string }) => c.theme === "ano_novo").status).toBe(
      "ativo",
    );

    const state = (await get(ctx.app, g, "/player/state")).json();
    expect(state.liveEvent).toMatchObject({
      theme: "ano_novo",
      effect: "fogos",
      profitPercent: 50,
      art: { baseUrl: "https://imperio.crowntech.com.br/eventos/natal" },
    });
    expect(state.liveEvent.art.maps).toHaveLength(25);
    const profit1 = BigInt(
      state.businesses.find((b: { slug: string }) => b.slug === "agua").profitPerCycle,
    );
    expect(profit1).toBe((profit0 * 150n) / 100n);

    let ev = (await get(ctx.app, g, "/live-event")).json();
    expect(ev).toMatchObject({ active: true, theme: "ano_novo", progress: "0" });
    expect(ev.tiers).toHaveLength(3);
    expect(ev.tiers.map((t: { gems: number }) => t.gems)).toEqual([10, 25, 60]);
    expect((await post(ctx.app, g, "/live-event/claim", {})).json().error.code).toBe(
      "EVENT_GOAL_NOT_REACHED",
    );

    // Faturamento do evento: produção registrada no ledger depois do início.
    const wallet = await ctx.db.playerWallet.findUniqueOrThrow({ where: { playerId: g.playerId } });
    await ctx.db.walletLedger.create({
      data: {
        playerId: g.playerId,
        currency: "COINS",
        delta: BigInt(ev.tiers[0].target),
        balanceAfter: wallet.coins,
        reason: "production_collect",
        createdAt: ctx.clock.now,
      },
    });
    ctx.clock.advance(1);
    const gemsBefore = BigInt(wallet.gems);
    const claim = await post(ctx.app, g, "/live-event/claim", {});
    expect(claim.statusCode).toBe(200);
    expect(claim.json()).toMatchObject({ tier: 1, gems: 10 });
    expect(BigInt(claim.json().state.wallet.gems)).toBe(gemsBefore + 10n);
    ev = (await get(ctx.app, g, "/live-event")).json();
    expect(ev.tiers[0]).toMatchObject({ completed: true, claimed: true });
    expect(ev.tiers[1]).toMatchObject({ claimed: false });
    expect((await post(ctx.app, g, "/live-event/claim", {})).json().error.code).toBe(
      "EVENT_GOAL_NOT_REACHED",
    );

    cal = (await admin("GET", "/live-events")).json();
    expect(cal.events[0]).toMatchObject({ state: "ativo", players: 1, claims: 1 });

    const ended = await admin("POST", "/live-events/ano_novo-2026-01-01/end");
    expect(ended.json()).toEqual({ id: "ano_novo-2026-01-01", state: "encerrado" });
    ctx.clock.advance(1);
    expect((await get(ctx.app, g, "/player/state")).json().liveEvent).toBeNull();
    expect((await get(ctx.app, g, "/live-event")).json().active).toBe(false);
  });

  it("evento agendado começa sozinho na data e pode ser cancelado antes", async () => {
    ctx = await createTestContext();
    const g = await newGuest(ctx.app);
    const r = await admin("POST", "/live-events", {
      theme: "carnaval",
      startsAt: "2026-01-02T03:00:00.000Z",
      endsAt: "2026-01-04T03:00:00.000Z",
      profitPercent: 80,
    });
    expect(r.json().id).toBe("carnaval-2026-01-02");
    expect((await get(ctx.app, g, "/player/state")).json().liveEvent).toBeNull();
    ctx.clock.advance(24 * 3600);
    expect((await get(ctx.app, g, "/player/state")).json().liveEvent).toMatchObject({
      theme: "carnaval",
      profitPercent: 80,
      art: null,
    });
    const r2 = await admin("POST", "/live-events", {
      theme: "pascoa",
      startsAt: "2026-02-01T03:00:00.000Z",
      endsAt: "2026-02-03T03:00:00.000Z",
    });
    expect(r2.statusCode).toBe(200);
    expect((await admin("POST", "/live-events/pascoa-2026-02-01/end")).json().state).toBe(
      "cancelado",
    );
    const bad = await admin("POST", "/live-events", {
      theme: "inexistente",
      startsAt: "2026-03-01T03:00:00.000Z",
      endsAt: "2026-03-03T03:00:00.000Z",
    });
    expect(bad.json().error.code).toBe("EVENT_THEME_UNKNOWN");
  });
});
