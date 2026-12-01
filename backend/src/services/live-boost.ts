import type { Db, Tx } from "../db/prisma.js";
import { THEMES, type SeasonalTheme } from "../economy/seasonal.js";

// Evento comemorativo ativo agora (ADR 0036). Separado de live-events.ts para game.ts poder
// aplicar o bônus de lucro sem importar o resto (evita ciclo de imports).

export async function activeLiveEvent(db: Db | Tx, now: Date) {
  return db.liveEvent.findFirst({
    where: { startsAt: { lte: now }, endsAt: { gt: now } },
    orderBy: { startsAt: "desc" },
  });
}

/** Site onde fica a arte dos eventos (app.ts configura com SITE_URL). */
let siteUrl = "https://imperio.crowntech.com.br";
export function setEventSiteUrl(url: string) {
  siteUrl = url.replace(/\/$/, "");
}

/** Arte das cidades por tema: mapas que já têm a versão enfeitada no site. */
export const ART_MAPS: Record<string, string[]> = {
  natal: [
    "praia",
    "cidade",
    "porto",
    "centro",
    "industrial",
    "serra",
    "ilha",
    "espaco",
    "piratas",
    "atlantida",
    "dinos",
    "pinguins",
    "doces",
    "brinquedos",
    "lua",
    "marte",
    "gatos",
    "saturno",
    "gelatina",
    "galaxia",
    "egito",
    "oeste",
    "medieval",
    "robos",
    "nuvens",
  ],
};

/** Resumo do evento (vai no estado do jogador): o bastante para enfeitar a cidade. */
export function liveEventSummary(ev: {
  id: string;
  theme: string;
  startsAt: Date;
  endsAt: Date;
  profitPercent: number;
}) {
  const theme: SeasonalTheme | undefined = THEMES.get(ev.theme);
  const art = theme?.art ?? null;
  return {
    id: ev.id,
    theme: ev.theme,
    title: theme?.title ?? ev.theme,
    tagline: theme?.tagline ?? "",
    emoji: theme?.emoji ?? "🎉",
    color: theme?.color ?? "#ff9f1c",
    effect: theme?.effect ?? "confete",
    profitPercent: ev.profitPercent,
    startsAt: ev.startsAt.toISOString(),
    endsAt: ev.endsAt.toISOString(),
    art: art ? { baseUrl: `${siteUrl}/eventos/${art}`, maps: ART_MAPS[art] ?? [] } : null,
  };
}

export type LiveEventSummary = ReturnType<typeof liveEventSummary>;

/** Evento ativo para o estado do jogador (null = nenhum). */
export async function liveEventForState(db: Db | Tx, now: Date) {
  const ev = await activeLiveEvent(db, now);
  return ev ? liveEventSummary(ev) : null;
}
