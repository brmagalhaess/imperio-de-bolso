import { dayBounds } from "../lib/time.js";

// Eventos de datas comemorativas (ADR 0036). O catálogo diz o que cada tema é (nome, efeito
// animado, arte das cidades) e em que janela costuma acontecer; quem LIGA o evento é o titular,
// no painel admin (tabela live_events). O painel usa as janelas sugeridas para lembrar o que
// precisa ser ativado. Datas em horário de Brasília (dayBounds).

/** Efeito animado desenhado pelo próprio jogo (sem arte baixada). */
export type SeasonalEffect =
  | "neve"
  | "fogos"
  | "confete"
  | "ovos"
  | "coracoes"
  | "bandeirinhas"
  | "estrelas"
  | "baloes"
  | "morcegos"
  | "moedas";

export interface SeasonalTheme {
  id: string;
  title: string;
  /** Texto curto do evento no jogo. */
  tagline: string;
  emoji: string;
  /** Cor principal (#rrggbb) do botão e do painel do evento. */
  color: string;
  effect: SeasonalEffect;
  /** Conjunto de arte das cidades (pasta em EVENT_ART_URL) ou null = só efeito. */
  art: string | null;
  /** Bônus de lucro sugerido (todos os mapas), em %. */
  profitPercent: number;
  /** Janela sugerida do ano `year` (início e fim, dias inteiros de Brasília). */
  window: (year: number) => { start: Date; end: Date };
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Meia-noite de Brasília do dia (mês 1–12). */
export function brDay(year: number, month: number, day: number): Date {
  return dayBounds(new Date(Date.UTC(year, month - 1, day, 15))).start;
}
const plusDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
export function easter(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/** N-ésimo domingo do mês (Dia das Mães = 2º de maio; dos Pais = 2º de agosto). */
function nthSunday(year: number, month: number, n: number): Date {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return brDay(year, month, 1 + ((7 - first) % 7) + (n - 1) * 7);
}

/** Última sexta de novembro (Black Friday). */
function blackFriday(year: number): Date {
  const last = new Date(Date.UTC(year, 10, 30)).getUTCDay();
  return brDay(year, 11, 30 - ((last - 5 + 7) % 7));
}

export const SEASONAL_THEMES: SeasonalTheme[] = [
  {
    id: "natal",
    title: "Natal",
    tagline: "A cidade inteira enfeitada para o Natal!",
    emoji: "🎄",
    color: "#d23c3c",
    effect: "neve",
    art: "natal",
    profitPercent: 50,
    window: (y) => ({ start: brDay(y, 12, 1), end: brDay(y, 12, 26) }),
  },
  {
    id: "ano_novo",
    title: "Ano Novo",
    tagline: "Fogos no céu e lucro extra para começar o ano!",
    emoji: "🎆",
    color: "#6a4bd6",
    effect: "fogos",
    art: "natal",
    profitPercent: 50,
    window: (y) => ({ start: brDay(y, 12, 26), end: brDay(y + 1, 1, 3) }),
  },
  {
    id: "carnaval",
    title: "Carnaval",
    tagline: "Confete, alegria e lucro extra no Carnaval!",
    emoji: "🎭",
    color: "#e0399a",
    effect: "confete",
    art: null,
    profitPercent: 50,
    window: (y) => {
      const p = easter(y);
      const tuesday = plusDays(brDay(y, p.month, p.day), -47);
      return { start: plusDays(tuesday, -10), end: plusDays(tuesday, 2) };
    },
  },
  {
    id: "pascoa",
    title: "Páscoa",
    tagline: "Ovos de chocolate e lucro extra na Páscoa!",
    emoji: "🐰",
    color: "#9b6b3d",
    effect: "ovos",
    art: null,
    profitPercent: 50,
    window: (y) => {
      const p = easter(y);
      const sunday = brDay(y, p.month, p.day);
      return { start: plusDays(sunday, -7), end: plusDays(sunday, 2) };
    },
  },
  {
    id: "dia_maes",
    title: "Dia das Mães",
    tagline: "Uma semana de carinho e lucro extra!",
    emoji: "💐",
    color: "#e05a86",
    effect: "coracoes",
    art: null,
    profitPercent: 30,
    window: (y) => {
      const sunday = nthSunday(y, 5, 2);
      return { start: plusDays(sunday, -6), end: plusDays(sunday, 1) };
    },
  },
  {
    id: "festa_junina",
    title: "Festa Junina",
    tagline: "Arraiá do Império: bandeirinhas e lucro extra!",
    emoji: "🌽",
    color: "#e08a1c",
    effect: "bandeirinhas",
    art: null,
    profitPercent: 50,
    window: (y) => ({ start: brDay(y, 6, 1), end: brDay(y, 7, 1) }),
  },
  {
    id: "dia_pais",
    title: "Dia dos Pais",
    tagline: "Uma semana especial com lucro extra!",
    emoji: "👔",
    color: "#2f6fd6",
    effect: "estrelas",
    art: null,
    profitPercent: 30,
    window: (y) => {
      const sunday = nthSunday(y, 8, 2);
      return { start: plusDays(sunday, -6), end: plusDays(sunday, 1) };
    },
  },
  {
    id: "dia_criancas",
    title: "Dia das Crianças",
    tagline: "Balões, brincadeiras e lucro extra!",
    emoji: "🎈",
    color: "#1fa3d6",
    effect: "baloes",
    art: null,
    profitPercent: 50,
    window: (y) => ({ start: brDay(y, 10, 5), end: brDay(y, 10, 13) }),
  },
  {
    id: "halloween",
    title: "Halloween",
    tagline: "Abóboras, morcegos e lucro assustador!",
    emoji: "🎃",
    color: "#e0701c",
    effect: "morcegos",
    art: null,
    profitPercent: 50,
    window: (y) => ({ start: brDay(y, 10, 24), end: brDay(y, 11, 2) }),
  },
  {
    id: "black_friday",
    title: "Black Friday",
    tagline: "Chuva de moedas e lucro em dobro!",
    emoji: "🛍️",
    color: "#222222",
    effect: "moedas",
    art: null,
    profitPercent: 100,
    window: (y) => {
      const friday = blackFriday(y);
      return { start: plusDays(friday, -3), end: plusDays(friday, 4) };
    },
  },
];

export const THEMES = new Map(SEASONAL_THEMES.map((t) => [t.id, t]));

/** Próxima janela de cada tema que ainda não terminou em `now` (deste ano ou do próximo). */
export function nextWindows(now: Date): { theme: SeasonalTheme; start: Date; end: Date }[] {
  const year = new Date(now.getTime() - 3 * 3_600_000).getUTCFullYear();
  return SEASONAL_THEMES.map((theme) => {
    for (const y of [year - 1, year, year + 1]) {
      const w = theme.window(y);
      if (w.end > now) return { theme, ...w };
    }
    return { theme, ...theme.window(year + 1) };
  }).sort((a, b) => a.start.getTime() - b.start.getTime());
}

// Metas do evento: faturar o equivalente a 1 h, 6 h e 24 h da renda do jogador ao entrar.
export const LIVE_TIER_HOURS = [1, 6, 24] as const;
export const LIVE_TIER_GEMS = [10, 25, 60] as const;
