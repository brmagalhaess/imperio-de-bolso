import { useEffect, useMemo, useState } from "react";
import type { Overview, TrendDay, Trends } from "./api";
import { useAdmin, type ViewProps } from "./App";

// Painel v4 (2026-11-28): visão geral com indicadores grandes e variação, quem está online
// agora, atividade ao vivo, gráfico de área com vários indicadores, funil com conversão entre
// mapas e os jogadores mais avançados. Sem biblioteca de gráficos: SVG simples.

export interface Live {
  online: number;
  last5m: number;
  lastHour: number;
  onlineByMap: { district: string | null; players: number }[];
  events: {
    id: string;
    playerId: string | null;
    displayName: string;
    platform: string | null;
    name: string;
    props: Record<string, unknown>;
    at: string;
  }[];
  top: {
    playerId: string;
    displayName: string;
    platform: string | null;
    appVersion: string | null;
    stars: number;
    maps: number | null;
    investorStars: number;
    businesses: number;
    district: string | null;
    lastSeenAt: string | null;
  }[];
  serverTime: string;
}

export const num = (v: number) => v.toLocaleString("pt-BR");
export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number | null) =>
  v === null ? "—" : `${Math.round(v * 100)}%`;
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** "há 3 min", "há 2 h", "há 4 d". */
export function ago(iso: string | null, nowIso: string): string {
  if (!iso) return "nunca";
  const s = Math.max(0, (Date.parse(nowIso) - Date.parse(iso)) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86_400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86_400)} d`;
}

const PLATFORM_ICON: Record<string, string> = { ios: "🍎", android: "🤖" };

/** Evento do jogo em português, com ícone. */
function describe(
  name: string,
  props: Record<string, unknown>,
  mapName: (d: string | null) => string,
): [string, string] {
  const p = (k: string) => String(props[k] ?? "");
  // "taverna_papagaio" → "Taverna papagaio" (o evento guarda só o identificador do negócio).
  const biz = () => {
    const t = p("business").replace(/_/g, " ");
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  switch (name) {
    case "player_created":
      return ["🎉", "entrou no jogo pela primeira vez"];
    case "session_started":
      return ["▶️", `abriu o jogo (${mapName(p("district") || null)})`];
    case "tutorial_started":
      return ["📘", "começou o tutorial"];
    case "tutorial_completed":
      return ["🎓", "concluiu o tutorial"];
    case "business_purchased":
      return ["🏗️", `construiu ${biz()}`];
    case "business_upgraded":
      return ["⬆️", `evoluiu ${biz()} até o nível ${p("level")}`];
    case "manager_hired":
      return ["🧑‍💼", `contratou ajudante em ${biz()}`];
    case "manager_upgraded":
      return ["🧑‍💼", `ajudante de ${biz()} no nível ${p("level")}`];
    case "mission_claimed":
      return ["✅", "resgatou uma missão"];
    case "mission_chest_opened":
      return ["🎁", "abriu o baú das missões"];
    case "daily_reward_claimed":
      return ["📅", `pegou o prêmio do dia ${p("day")}`];
    case "rewarded_ad_completed":
      return ["📺", "assistiu a um anúncio"];
    case "prestige":
      return ["⭐", `vendeu o império (+${p("gained")} estrelas)`];
    case "podium_claimed":
      return ["🏆", `resgatou prêmio de pódio (${p("kind")})`];
    case "invite_redeemed":
      return ["🤝", "usou um código de convite"];
    case "invite_rewarded":
      return ["🤝", "ganhou diamantes por convites"];
    case "purchase_verified":
    case "purchase_completed":
      return ["💰", `comprou ${p("productId") || "na Loja"}`];
    case "crash":
      return ["💥", "o jogo travou"];
    default:
      return ["•", name.replace(/_/g, " ")];
  }
}

/** Variação entre dois valores: seta, cor e texto. */
export function Delta({
  now,
  before,
  label,
}: {
  now: number;
  before: number;
  label: string;
}) {
  if (before === 0 && now === 0)
    return <small className="muted">{label}: —</small>;
  const diff = now - before;
  const rel = before > 0 ? Math.round((diff / before) * 100) : null;
  const cls = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  return (
    <small className={`delta ${cls}`}>
      {diff > 0 ? "▲" : diff < 0 ? "▼" : "•"}{" "}
      {rel === null ? `+${num(diff)}` : `${rel > 0 ? "+" : ""}${rel}%`}{" "}
      <span className="muted">{label}</span>
    </small>
  );
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  const w = 100;
  const h = 28;
  const pts = values.map(
    (v, i) =>
      `${(i / Math.max(1, values.length - 1)) * w},${h - (v / max) * (h - 3) - 1}`,
  );
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <polygon
        points={`0,${h} ${pts.join(" ")} ${w},${h}`}
        fill={color}
        opacity="0.16"
      />
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function Kpi(props: {
  icon: string;
  label: string;
  value: string;
  color: string;
  children?: React.ReactNode;
  spark?: number[];
  pulse?: boolean;
}) {
  return (
    <div className="hero-kpi" style={{ borderTopColor: props.color }}>
      <div className="hero-kpi-head">
        <span
          className="hero-kpi-icon"
          style={{ background: `${props.color}22` }}
        >
          {props.icon}
        </span>
        <span>{props.label}</span>
        {props.pulse && <i className="pulse" />}
      </div>
      <strong>{props.value}</strong>
      {props.children}
      {props.spark && <Spark values={props.spark} color={props.color} />}
    </div>
  );
}

/** Faixa de indicadores do topo. */
export function HeroKpis({
  data,
  days,
  live,
}: {
  data: Overview;
  days: TrendDay[];
  live: Live | null;
}) {
  const last = days.slice(-14);
  const today = last.at(-1);
  const yesterday = last.at(-2);
  const week = days.slice(-7);
  const prevWeek = days.slice(-14, -7);
  return (
    <section className="hero-kpis">
      <Kpi
        icon="🟢"
        label="Online agora"
        value={live ? num(live.online) : "—"}
        color="#1f8c48"
        pulse={!!live && live.online > 0}
      >
        <small className="muted">
          {live
            ? `${num(live.last5m)} em 5 min · ${num(live.lastHour)} na última hora`
            : "carregando…"}
        </small>
      </Kpi>
      <Kpi
        icon="👥"
        label="Ativos hoje"
        value={num(data.dau)}
        color="#0f8f8a"
        spark={last.map((d) => d.activePlayers)}
      >
        <Delta
          now={today?.activePlayers ?? data.dau}
          before={yesterday?.activePlayers ?? 0}
          label="vs ontem"
        />
      </Kpi>
      <Kpi
        icon="✨"
        label="Novos hoje"
        value={num(data.newToday)}
        color="#ff9f1c"
        spark={last.map((d) => d.newPlayers)}
      >
        <Delta
          now={sum(week.map((d) => d.newPlayers))}
          before={sum(prevWeek.map((d) => d.newPlayers))}
          label="7 dias vs 7 anteriores"
        />
      </Kpi>
      <Kpi
        icon="💰"
        label="Receita (7 dias)"
        value={brl(sum(week.map((d) => d.revenueBRL)))}
        color="#1f8c48"
        spark={last.map((d) => d.revenueBRL)}
      >
        <Delta
          now={sum(week.map((d) => d.revenueBRL))}
          before={sum(prevWeek.map((d) => d.revenueBRL))}
          label="vs 7 anteriores"
        />
      </Kpi>
      <Kpi
        icon="📺"
        label="Anúncios (7 dias)"
        value={num(sum(week.map((d) => d.adViews)))}
        color="#8a5cf6"
        spark={last.map((d) => d.adViews)}
      >
        <Delta
          now={sum(week.map((d) => d.adViews))}
          before={sum(prevWeek.map((d) => d.adViews))}
          label="vs 7 anteriores"
        />
      </Kpi>
      <Kpi
        icon="🔁"
        label="Retenção D1 / D7"
        value={`${pct(data.d1Retention)} / ${pct(data.d7Retention)}`}
        color="#e0a800"
      >
        <small className="muted">
          {num(data.players)} jogadores · {num(data.wau)} ativos em 7 dias
        </small>
      </Kpi>
    </section>
  );
}

const SERIES: {
  key: keyof TrendDay;
  label: string;
  color: string;
  money?: boolean;
}[] = [
  { key: "activePlayers", label: "Ativos", color: "#0f8f8a" },
  { key: "newPlayers", label: "Novos", color: "#ff9f1c" },
  { key: "adViews", label: "Anúncios", color: "#8a5cf6" },
  { key: "revenueBRL", label: "Receita", color: "#1f8c48", money: true },
  { key: "purchases", label: "Compras", color: "#d94f4f" },
];

/** Gráfico de área grande: escolha o indicador e passe o mouse para ver o dia. */
export function BigChart({
  days,
  keys,
}: {
  days: TrendDay[];
  /** Indicadores oferecidos (na ordem dada); sem isto, todos. */
  keys?: (keyof TrendDay)[];
}) {
  const options = keys
    ? keys.map((k) => SERIES.find((s) => s.key === k)!)
    : SERIES;
  const [key, setKey] = useState<keyof TrendDay>(options[0]!.key);
  const [hover, setHover] = useState<number | null>(null);
  const serie = options.find((s) => s.key === key)!;
  const values = days.map((d) => Number(d[key]));
  const max = Math.max(1, ...values);
  const W = 800;
  const H = 240;
  const pad = { l: 44, r: 12, t: 12, b: 26 };
  const x = (i: number) =>
    pad.l + (i / Math.max(1, values.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const show = (v: number) => (serie.money ? brl(v) : num(v));
  const dayLabel = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  const i = hover ?? values.length - 1;
  return (
    <div className="big-chart">
      <div className="big-chart-head">
        <div className="seg">
          {options.map((s) => (
            <button
              key={s.key}
              className={s.key === key ? "active" : ""}
              style={s.key === key ? { background: s.color } : undefined}
              onClick={() => setKey(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="big-chart-value">
          <strong style={{ color: serie.color }}>{show(values[i] ?? 0)}</strong>
          <span className="muted">
            {days[i] ? dayLabel(days[i].day) : ""} · total {show(sum(values))}
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - box.left) / box.width) * W;
          const idx = Math.round(
            ((px - pad.l) / (W - pad.l - pad.r)) * (values.length - 1),
          );
          setHover(Math.min(values.length - 1, Math.max(0, idx)));
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke="#ecd9b0"
              strokeDasharray="4 4"
            />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
              {serie.money ? Math.round(t) : num(t)}
            </text>
          </g>
        ))}
        <polygon
          points={`${x(0)},${y(0)} ${line} ${x(values.length - 1)},${y(0)}`}
          fill={serie.color}
          opacity="0.14"
        />
        <polyline
          points={line}
          fill="none"
          stroke={serie.color}
          strokeWidth="2.5"
        />
        {values.length > 0 && (
          <>
            <line
              x1={x(i)}
              x2={x(i)}
              y1={pad.t}
              y2={H - pad.b}
              stroke={serie.color}
              opacity="0.35"
            />
            <circle cx={x(i)} cy={y(values[i] ?? 0)} r="5" fill={serie.color} />
          </>
        )}
        {days.length > 0 &&
          [0, Math.floor((days.length - 1) / 2), days.length - 1].map((d) => (
            <text
              key={d}
              x={x(d)}
              y={H - 6}
              textAnchor={
                d === 0 ? "start" : d === days.length - 1 ? "end" : "middle"
              }
              className="tick"
            >
              {dayLabel(days[d]!.day)}
            </text>
          ))}
      </svg>
    </div>
  );
}

/** Atividade ao vivo: últimos acontecimentos do jogo, em português. */
export function LiveFeed({
  live,
  mapName,
  openPlayer,
}: {
  live: Live | null;
  mapName: (d: string | null) => string;
  openPlayer: (id: string) => void;
}) {
  if (!live) return <p className="muted">Carregando…</p>;
  if (live.events.length === 0)
    return <p className="muted">Nada aconteceu ainda.</p>;
  return (
    <ul className="feed">
      {live.events.map((e) => {
        const [icon, text] = describe(e.name, e.props, mapName);
        return (
          <li
            key={e.id}
            className={e.playerId ? "clickable" : ""}
            onClick={() => e.playerId && openPlayer(e.playerId)}
          >
            <span className="feed-icon">{icon}</span>
            <span className="feed-text">
              <b>{e.displayName}</b> {text}
            </span>
            <span className="feed-when">
              {PLATFORM_ICON[e.platform ?? ""] ?? ""}{" "}
              {ago(e.at, live.serverTime)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Funil por mapa: quantos chegaram e quanto se perde de um mapa para o outro. */
export function Funnel({
  funnel,
  players,
  mapName,
}: {
  funnel: { district: string; players: number }[];
  players: number;
  mapName: (d: string | null) => string;
}) {
  const reached = funnel.filter((m, i) => m.players > 0 || i < 3);
  const max = Math.max(1, ...funnel.map((m) => m.players));
  const beyond = funnel.length - reached.length;
  return (
    <div className="funnel">
      {reached.map((m, i) => {
        const prev = i > 0 ? reached[i - 1]!.players : players;
        const conv = prev > 0 ? m.players / prev : 0;
        return (
          <div className="funnel-row" key={m.district}>
            <span className="funnel-name">
              <i>{i + 1}</i>
              {mapName(m.district)}
            </span>
            <span className="funnel-bar">
              <span
                style={{ width: `${Math.max(1.5, (m.players / max) * 100)}%` }}
              />
            </span>
            <b>{num(m.players)}</b>
            <small className={conv < 0.4 ? "down" : "muted"}>
              {i === 0
                ? `${pct(conv)} dos jogadores`
                : `${pct(conv)} do anterior`}
            </small>
          </div>
        );
      })}
      {beyond > 0 && (
        <p className="muted">Ninguém chegou ainda aos outros {beyond} mapas.</p>
      )}
    </div>
  );
}

/** Jogadores mais avançados (estrelas de evolução). */
export function TopPlayers({
  live,
  mapName,
  openPlayer,
}: {
  live: Live | null;
  mapName: (d: string | null) => string;
  openPlayer: (id: string) => void;
}) {
  if (!live) return <p className="muted">Carregando…</p>;
  if (live.top.length === 0)
    return <p className="muted">Ninguém evoluiu ainda.</p>;
  return (
    <table className="top-players">
      <thead>
        <tr>
          <th>#</th>
          <th>Jogador</th>
          <th className="num">⭐ Evolução</th>
          <th className="num">Mapas</th>
          <th>Onde está</th>
          <th>Visto</th>
        </tr>
      </thead>
      <tbody>
        {live.top.map((p, i) => (
          <tr
            key={p.playerId}
            className="clickable"
            onClick={() => openPlayer(p.playerId)}
          >
            <td className="num">{i + 1}</td>
            <td>
              <span className="avatar">
                {p.displayName.slice(0, 1).toUpperCase()}
              </span>
              {p.displayName}{" "}
              <small className="muted">
                {PLATFORM_ICON[p.platform ?? ""] ?? ""} {p.appVersion ?? ""}
              </small>
            </td>
            <td className="num">{num(p.stars)}</td>
            <td className="num">{p.maps ?? "—"}</td>
            <td>
              {mapName(p.district)}{" "}
              <small className="muted">· {num(p.businesses)} negócios</small>
            </td>
            <td className="muted">{ago(p.lastSeenAt, live.serverTime)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Topo da visão geral: indicadores, gráfico grande e atividade ao vivo. */
export function Dashboard(
  props: ViewProps & { data: Overview; mapName: (d: string | null) => string },
) {
  const [days, setDays] = useState(30);
  const { data: trends } = useAdmin<Trends>(`/trends?days=${days}`, props);
  const { data: live, reload } = useAdmin<Live>("/live", props);
  useEffect(() => {
    const t = setInterval(() => void reload(), 20_000);
    return () => clearInterval(t);
  }, [reload]);
  const series = useMemo(() => trends?.days ?? [], [trends]);
  return (
    <>
      <HeroKpis data={props.data} days={series} live={live} />
      <div className="dash-grid">
        <section className="panel">
          <div className="section-head">
            <h2>Tendências</h2>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              <option value={7}>7 dias</option>
              <option value={30}>30 dias</option>
              <option value={90}>90 dias</option>
            </select>
          </div>
          {series.length === 0 ? (
            <p className="muted">Carregando…</p>
          ) : (
            <BigChart days={series} />
          )}
        </section>
        <section className="panel">
          <div className="section-head">
            <h2>
              Ao vivo <i className="pulse" />
            </h2>
            <small className="muted">atualiza a cada 20 s</small>
          </div>
          {live && live.onlineByMap.length > 0 && (
            <div className="chips">
              {live.onlineByMap.map((m) => (
                <span className="chip" key={String(m.district)}>
                  {props.mapName(m.district)} · {m.players}
                </span>
              ))}
            </div>
          )}
          <LiveFeed
            live={live}
            mapName={props.mapName}
            openPlayer={props.openPlayer}
          />
        </section>
      </div>
      <div className="dash-grid even">
        <section className="panel">
          <h2>Funil por mapa</h2>
          <Funnel
            funnel={props.data.mapFunnel}
            players={props.data.players}
            mapName={props.mapName}
          />
        </section>
        <section className="panel">
          <h2>Jogadores mais avançados</h2>
          <TopPlayers
            live={live}
            mapName={props.mapName}
            openPlayer={props.openPlayer}
          />
        </section>
      </div>
    </>
  );
}

// --- Jogadores: resumo da lista e progresso mapa a mapa (painel v4) ---

const EVOLUTION_LEVELS = [1, 10, 25, 50, 100];
const evolutionOf = (level: number) =>
  EVOLUTION_LEVELS.filter((l) => level >= l).length;
const ONLINE_MS = 2 * 60_000;

export const isOnline = (lastSeenAt: string | null) =>
  !!lastSeenAt && Date.now() - Date.parse(lastSeenAt) < ONLINE_MS;

/** Nome com avatar, bolinha de online e código do jogador. */
export function PlayerName(props: {
  name: string;
  code: string;
  lastSeenAt: string | null;
  staff?: boolean;
}) {
  return (
    <span className="player-name">
      <span className="avatar">
        {props.name.slice(0, 1).toUpperCase()}
        {isOnline(props.lastSeenAt) && <i className="online-dot" />}
      </span>
      <span>
        <b>{props.name}</b>
        {props.staff ? <span className="muted"> · equipe</span> : null}
        <small className="mono muted">{props.code}</small>
      </span>
    </span>
  );
}

/** Faixa de resumo acima da lista de jogadores. */
export function PlayersSummary(props: {
  rows: {
    lastSeenAt: string | null;
    platform: string | null;
    unlockedMaps?: number | null;
    evoStars?: number;
    linked: boolean;
  }[];
}) {
  const r = props.rows;
  const day = r.filter(
    (p) => p.lastSeenAt && Date.now() - Date.parse(p.lastSeenAt) < 86_400_000,
  ).length;
  const maps = r.filter((p) => p.unlockedMaps);
  const avg = maps.length
    ? sum(maps.map((p) => p.unlockedMaps ?? 0)) / maps.length
    : 0;
  const items: [string, string, string][] = [
    ["Na lista", num(r.length), "jogadores carregados"],
    [
      "Online agora",
      num(r.filter((p) => isOnline(p.lastSeenAt)).length),
      `${num(day)} nas últimas 24 h`,
    ],
    [
      "Aparelhos",
      `🍎 ${num(r.filter((p) => p.platform === "ios").length)} · 🤖 ${num(r.filter((p) => p.platform === "android").length)}`,
      "iPhone · Android",
    ],
    [
      "Mapas abertos (média)",
      avg ? avg.toFixed(1).replace(".", ",") : "—",
      `maior: ${Math.max(0, ...r.map((p) => p.unlockedMaps ?? 0))} de 25`,
    ],
    [
      "Estrelas de evolução",
      num(sum(r.map((p) => p.evoStars ?? 0))),
      `${num(r.filter((p) => p.linked).length)} com conta vinculada`,
    ],
  ];
  return (
    <section className="summary-strip">
      {items.map(([label, value, hint]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
          <small className="muted">{hint}</small>
        </div>
      ))}
    </section>
  );
}

/** Progresso do jogador mapa a mapa: quanto falta para o nível 100 e as estrelas. */
export function PlayerMaps(props: {
  businesses: {
    slug: string;
    name: string;
    district: string;
    level: number;
    maxLevel?: number;
    helper: boolean;
    helperLevel?: number;
  }[];
  unlocked: number | null | undefined;
  mapNames: Record<string, string>;
}) {
  const order = Object.keys(props.mapNames);
  const rows = order
    .map((d, i) => ({
      d,
      i,
      list: props.businesses.filter((b) => b.district === d),
      total: d === "praia" ? 6 : 12,
    }))
    .filter((m) => m.list.length > 0 || m.i < (props.unlocked ?? 1));
  if (rows.length === 0) return <p className="muted">Nenhum negócio ainda.</p>;
  return (
    <div className="maps-progress">
      {rows.map((m) => {
        const maxed = m.list.filter(
          (b) => b.level >= (b.maxLevel ?? 100),
        ).length;
        const stars = sum(m.list.map((b) => evolutionOf(b.level)));
        const done = sum(m.list.map((b) => b.level)) / (m.total * 100);
        return (
          <div className="map-row" key={m.d}>
            <div className="map-row-head">
              <b>
                <i>{m.i + 1}</i>
                {props.mapNames[m.d]}
              </b>
              <span className="muted">
                {m.list.length}/{m.total} negócios · {maxed}/{m.total} no nível
                100 · ⭐ {stars}/{m.total * 5}
              </span>
              <strong className={maxed === m.total ? "up" : ""}>
                {maxed === m.total
                  ? "✓ completo"
                  : `${Math.round(done * 100)}%`}
              </strong>
            </div>
            <div className="funnel-bar">
              <span style={{ width: `${Math.max(1, done * 100)}%` }} />
            </div>
            {m.list.length > 0 && (
              <div className="chips">
                {m.list.map((b) => (
                  <span
                    key={b.slug}
                    className={`chip evo${evolutionOf(b.level)}`}
                    title={`${evolutionOf(b.level)} de 5 evoluções`}
                  >
                    {b.name} · nv {b.level}
                    {b.helper ? ` · 👷${b.helperLevel ?? 1}` : ""}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
