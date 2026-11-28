import { useMemo, useState } from "react";
import type { Economy } from "./api";
import {
  DISTRICT_NAMES,
  districtName,
  fmt,
  reasonName,
  short,
  useAdmin,
  type ViewProps,
} from "./App";
import { Delta, Kpi, num, sum } from "./dashboard";

// Aba Economia (painel v4): diamantes e moedas em circulação, de onde vêm e para onde vão,
// diamantes por dia, resumo por mapa (clicável) e os negócios com a distribuição de evolução.

const TIER_LABELS = ["1–9", "10–24", "25–49", "50–99", "100"];
const big = (v: string | undefined) => {
  try {
    return Number(BigInt(v ?? "0"));
  } catch {
    return 0;
  }
};
const dayLabel = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);

/** Barra empilhada com as 5 faixas de evolução (do nível 1 ao 100). */
function TierBar({ tiers }: { tiers: number[] }) {
  const total = sum(tiers);
  if (total === 0) return <div className="tier-bar empty" />;
  return (
    <div
      className="tier-bar"
      title={tiers.map((t, i) => `Nv ${TIER_LABELS[i]}: ${num(t)}`).join(" · ")}
    >
      {tiers.map((t, i) =>
        t > 0 ? (
          <span
            key={i}
            className={`tier t${i + 1}`}
            style={{ width: `${(t / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}

/** Entradas (para cima) e saídas (para baixo) de diamantes por dia. */
function GemsChart({ days }: { days: NonNullable<Economy["gemsDaily"]> }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => Math.max(d.earned, d.spent)));
  const W = 800;
  const H = 250;
  const pad = { l: 46, r: 10, t: 10, b: 24 };
  const mid = pad.t + (H - pad.t - pad.b) / 2;
  const half = (H - pad.t - pad.b) / 2 - 4;
  const slot = (W - pad.l - pad.r) / Math.max(1, days.length);
  const i = hover ?? days.length - 1;
  const d = days[i];
  return (
    <div className="big-chart">
      <div className="big-chart-head">
        <div className="legend">
          <span>
            <i style={{ background: "var(--green)" }} /> ganhos
          </span>
          <span>
            <i style={{ background: "var(--red)" }} /> gastos
          </span>
        </div>
        {d && (
          <div className="big-chart-value">
            <strong>
              <span style={{ color: "var(--green)" }}>+{num(d.earned)}</span>{" "}
              <span style={{ color: "var(--red)" }}>−{num(d.spent)}</span>
            </strong>
            <span className="muted">
              {dayLabel(d.day)} · saldo {d.earned - d.spent >= 0 ? "+" : "−"}
              {num(Math.abs(d.earned - d.spent))}
            </span>
          </div>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} onMouseLeave={() => setHover(null)}>
        {[1, -1].map((s) => (
          <text
            key={s}
            x={pad.l - 6}
            y={mid - s * half + 4}
            textAnchor="end"
            className="tick"
          >
            {num(max)}
          </text>
        ))}
        <line
          x1={pad.l}
          x2={W - pad.r}
          y1={mid}
          y2={mid}
          stroke="#ecd9b0"
          strokeWidth="1.5"
        />
        {days.map((day, k) => {
          const x = pad.l + k * slot;
          const up = (day.earned / max) * half;
          const down = (day.spent / max) * half;
          return (
            <g key={day.day} onMouseEnter={() => setHover(k)}>
              <rect
                x={x}
                y={pad.t}
                width={slot}
                height={H - pad.t - pad.b}
                fill={k === i ? "#fff6e3" : "transparent"}
              />
              <rect
                x={x + slot * 0.18}
                y={mid - up}
                width={slot * 0.64}
                height={up}
                rx="3"
                fill="var(--green)"
                opacity={k === i ? 1 : 0.7}
              />
              <rect
                x={x + slot * 0.18}
                y={mid}
                width={slot * 0.64}
                height={down}
                rx="3"
                fill="var(--red)"
                opacity={k === i ? 1 : 0.7}
              />
              {(k === 0 || k === days.length - 1 || k % 3 === 0) && (
                <text
                  x={x + slot / 2}
                  y={H - 6}
                  textAnchor="middle"
                  className="tick"
                >
                  {dayLabel(day.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface Flow {
  reason: string;
  value: number;
  count: number;
}

/** Lista de motivos com barra e participação no total. */
function FlowList({
  rows,
  tone,
  show,
}: {
  rows: Flow[];
  tone: "in" | "out";
  show: (v: number) => string;
}) {
  if (rows.length === 0)
    return <p className="muted">Nada nos últimos 7 dias.</p>;
  const total = sum(rows.map((r) => r.value));
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <div className="flow-list">
      {rows.map((r) => (
        <div className="flow-row" key={r.reason} title={r.reason}>
          <span>{reasonName(r.reason)}</span>
          <div className="funnel-bar">
            <span
              className={tone}
              style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
            />
          </div>
          <b>{show(r.value)}</b>
          <small className="muted">
            {total > 0 ? Math.round((r.value / total) * 100) : 0}% ·{" "}
            {num(r.count)}×
          </small>
        </div>
      ))}
    </div>
  );
}

export function EconomyView(props: ViewProps) {
  const { data, reload } = useAdmin<Economy>("/economy", props);
  const [district, setDistrict] = useState("");
  const [currency, setCurrency] = useState<"GEMS" | "COINS">("GEMS");

  const maps = useMemo(() => {
    const list = data?.businesses ?? [];
    return Object.keys(DISTRICT_NAMES)
      .map((id, index) => {
        const bs = list.filter((b) => b.district === id);
        const owned = sum(bs.map((b) => b.owners));
        const tiers = [0, 1, 2, 3, 4].map((t) =>
          sum(bs.map((b) => b.tiers[t] ?? 0)),
        );
        return {
          id,
          index,
          businesses: bs.length,
          players: Math.max(0, ...bs.map((b) => b.owners)),
          owned,
          helpers: sum(bs.map((b) => b.helpers)),
          avgLevel: owned
            ? sum(bs.map((b) => (b.avgLevel ?? 0) * b.owners)) / owned
            : null,
          tiers,
          maxed: owned ? (tiers[4] ?? 0) / owned : 0,
        };
      })
      .filter((m) => m.businesses > 0);
  }, [data]);

  const flows = useMemo(() => {
    const of = (cur: string, side: "earned" | "spent"): Flow[] =>
      (data?.flows7d ?? [])
        .filter((f) => f.currency === cur)
        .map((f) => {
          // Servidor antigo (sem earned/spent): usa o sinal do total.
          const total = big(f.total);
          const value =
            f[side] !== undefined
              ? big(f[side])
              : side === "earned"
                ? Math.max(0, total)
                : Math.max(0, -total);
          return { reason: f.reason, value, count: f.count };
        })
        .filter((f) => f.value > 0)
        .sort((a, b) => b.value - a.value);
    return {
      GEMS: { in: of("GEMS", "earned"), out: of("GEMS", "spent") },
      COINS: { in: of("COINS", "earned"), out: of("COINS", "spent") },
    };
  }, [data]);

  if (!data) return <p className="muted">Carregando…</p>;

  const rows = data.businesses.filter(
    (b) => !district || b.district === district,
  );
  const maxOwners = Math.max(1, ...rows.map((b) => b.owners));
  const daily = data.gemsDaily ?? [];
  const week = daily.slice(-7);
  const prev = daily.slice(-14, -7);
  const earned7 = sum(flows.GEMS.in.map((f) => f.value));
  const spent7 = sum(flows.GEMS.out.map((f) => f.value));
  const owned = sum(data.businesses.map((b) => b.owners));
  const helpers = sum(data.businesses.map((b) => b.helpers));
  const maxed = sum(data.businesses.map((b) => b.tiers[4] ?? 0));
  const maxPlayers = Math.max(1, ...maps.map((m) => m.players));
  const cur = flows[currency];
  const show = currency === "GEMS" ? num : (v: number) => short(Math.round(v));

  return (
    <>
      <div className="toolbar">
        <span className="muted">
          Sem as contas da equipe. Entradas e saídas dos últimos 7 dias.
        </span>
        <button onClick={() => void reload()}>Atualizar</button>
      </div>

      <section className="hero-kpis">
        <Kpi
          icon="💎"
          label="Diamantes em circulação"
          value={data.circulation ? fmt(data.circulation.gems) : "—"}
          color="#8a5cf6"
        >
          <small className="muted">guardados pelos jogadores agora</small>
        </Kpi>
        <Kpi
          icon="⬆️"
          label="Diamantes ganhos (7 dias)"
          value={num(earned7)}
          color="#1f8c48"
          spark={daily.length ? daily.map((d) => d.earned) : undefined}
        >
          <Delta
            now={sum(week.map((d) => d.earned))}
            before={sum(prev.map((d) => d.earned))}
            label="vs 7 anteriores"
          />
        </Kpi>
        <Kpi
          icon="⬇️"
          label="Diamantes gastos (7 dias)"
          value={num(spent7)}
          color="#d94f4f"
          spark={daily.length ? daily.map((d) => d.spent) : undefined}
        >
          <Delta
            now={sum(week.map((d) => d.spent))}
            before={sum(prev.map((d) => d.spent))}
            label="vs 7 anteriores"
          />
        </Kpi>
        <Kpi
          icon="⚖️"
          label="Saldo de diamantes (7 dias)"
          value={`${earned7 - spent7 >= 0 ? "+" : "−"}${num(Math.abs(earned7 - spent7))}`}
          color="#e0a800"
        >
          <small className="muted">
            {earned7 > 0
              ? `gastam ${Math.round((spent7 / earned7) * 100)}% do que ganham`
              : "sem ganhos no período"}
          </small>
        </Kpi>
        <Kpi
          icon="🪙"
          label="Moedas em circulação"
          value={data.circulation ? short(data.circulation.coins) : "—"}
          color="#ff9f1c"
        >
          <small className="muted">saldo somado dos jogadores</small>
        </Kpi>
        <Kpi
          icon="🏪"
          label="Negócios comprados"
          value={num(owned)}
          color="#0f8f8a"
        >
          <small className="muted">
            {num(maxed)} no nível 100 · {num(helpers)} com ajudante
          </small>
        </Kpi>
      </section>

      <div className="dash-grid">
        <section className="panel">
          <div className="section-head">
            <h2>Diamantes por dia</h2>
            <small className="muted">últimos 14 dias</small>
          </div>
          {daily.length === 0 ? (
            <p className="muted">Sem dados ainda.</p>
          ) : (
            <GemsChart days={daily} />
          )}
        </section>
        <section className="panel">
          <div className="section-head">
            <h2>De onde vêm e para onde vão</h2>
            <div className="seg">
              <button
                className={currency === "GEMS" ? "active" : ""}
                onClick={() => setCurrency("GEMS")}
              >
                💎 Diamantes
              </button>
              <button
                className={currency === "COINS" ? "active" : ""}
                onClick={() => setCurrency("COINS")}
              >
                🪙 Moedas
              </button>
            </div>
          </div>
          <h3 className="flow-title in">Entradas</h3>
          <FlowList rows={cur.in} tone="in" show={show} />
          <h3 className="flow-title out">Saídas</h3>
          <FlowList rows={cur.out} tone="out" show={show} />
        </section>
      </div>

      <section className="panel">
        <div className="section-head">
          <h2>Mapas</h2>
          <div className="legend">
            {TIER_LABELS.map((t, i) => (
              <span key={t}>
                <i className={`tier t${i + 1}`} /> Nv {t}
              </span>
            ))}
          </div>
        </div>
        <table className="maps-table">
          <thead>
            <tr>
              <th>Mapa</th>
              <th className="num">Jogadores</th>
              <th className="wide" />
              <th className="num">Nível médio</th>
              <th className="wide">Evolução dos negócios</th>
              <th className="num">No nível 100</th>
              <th className="num">Ajudantes</th>
            </tr>
          </thead>
          <tbody>
            {maps.map((m) => (
              <tr
                key={m.id}
                className={`clickable ${district === m.id ? "selected" : ""}`}
                onClick={() => setDistrict(district === m.id ? "" : m.id)}
                title="Clique para ver só os negócios deste mapa"
              >
                <td className="funnel-name">
                  <i>{m.index + 1}</i>
                  {districtName(m.id)}
                </td>
                <td className="num">{num(m.players)}</td>
                <td className="wide">
                  <div className="funnel-bar">
                    <span
                      style={{
                        width: `${m.players ? Math.max(2, (m.players / maxPlayers) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </td>
                <td className="num">
                  {m.avgLevel === null
                    ? "—"
                    : m.avgLevel.toFixed(1).replace(".", ",")}
                </td>
                <td className="wide">
                  <TierBar tiers={m.tiers} />
                </td>
                <td className="num">
                  {m.owned ? `${Math.round(m.maxed * 100)}%` : "—"}
                </td>
                <td className="num">{num(m.helpers)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="section-head">
        <h2>
          Negócios{" "}
          <small className="muted">
            {district ? districtName(district) : "todos os mapas"} ·{" "}
            {rows.length}
          </small>
        </h2>
        <select value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">Todos os mapas</option>
          {Object.entries(DISTRICT_NAMES).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <table>
        <thead>
          <tr>
            <th>Negócio</th>
            {!district && <th>Mapa</th>}
            <th className="num">Preço</th>
            <th className="num">Donos</th>
            <th className="wide" />
            <th className="num">Ajudantes</th>
            <th className="num">Nível médio</th>
            <th className="num">Maior</th>
            <th className="wide">Evolução</th>
            <th className="num">No nível 100</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.slug}>
              <td>{b.name}</td>
              {!district && (
                <td className="muted">{districtName(b.district)}</td>
              )}
              <td className="num">{short(b.cost)}</td>
              <td className="num">{num(b.owners)}</td>
              <td className="wide">
                <div className="funnel-bar">
                  <span
                    style={{
                      width: `${b.owners ? Math.max(2, (b.owners / maxOwners) * 100) : 0}%`,
                    }}
                  />
                </div>
              </td>
              <td className="num">{num(b.helpers)}</td>
              <td className="num">
                {b.avgLevel === null
                  ? "—"
                  : b.avgLevel.toFixed(1).replace(".", ",")}
              </td>
              <td className="num">{b.maxLevel ?? "—"}</td>
              <td className="wide">
                <TierBar tiers={b.tiers} />
              </td>
              <td className="num">{b.tiers[4] ? num(b.tiers[4]) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
