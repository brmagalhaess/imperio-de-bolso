import { useEffect, useState } from "react";
import { adminGet, adminPost, ApiError } from "./api";
import { useAdmin, type ViewProps } from "./App";

// Eventos de datas comemorativas (ADR 0036): calendário com lembretes do que precisa ser ligado,
// agendar/ligar com um clique (datas e bônus editáveis) e encerrar. O lembrete aparece no topo
// de todas as abas enquanto houver evento atrasado ou chegando sem estar agendado.

export interface CalendarItem {
  theme: string;
  title: string;
  emoji: string;
  color: string;
  effect: string;
  hasArt: boolean;
  profitPercent: number;
  suggestedStart: string;
  suggestedEnd: string;
  daysUntil: number;
  status: "ativo" | "agendado" | "atrasado" | "lembrete" | "futuro";
  eventId: string | null;
}

export interface LiveEventRow {
  id: string;
  theme: string;
  title: string;
  emoji: string;
  startsAt: string;
  endsAt: string;
  profitPercent: number;
  state: "agendado" | "ativo" | "encerrado";
  players: number;
  claims: number;
}

export interface Calendar {
  calendar: CalendarItem[];
  events: LiveEventRow[];
  serverTime: string;
}

const EFFECTS: Record<string, string> = {
  neve: "neve caindo",
  fogos: "fogos de artifício",
  confete: "confete",
  ovos: "ovos de Páscoa",
  coracoes: "corações",
  bandeirinhas: "bandeirinhas",
  estrelas: "estrelas",
  baloes: "balões",
  morcegos: "morcegos",
  moedas: "chuva de moedas",
};
const STATUS: Record<CalendarItem["status"], [string, string]> = {
  ativo: ["Ativo agora", "ok"],
  agendado: ["Agendado", "ok"],
  atrasado: ["Já devia estar ativo", "bad"],
  lembrete: ["Ativar em breve", "warn"],
  futuro: ["Mais para frente", ""],
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    timeZone: "America/Sao_Paulo",
  });
/** ISO → valor de <input type="date"> no fuso de Brasília. */
const toInput = (iso: string) =>
  new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
/** <input type="date"> → meia-noite de Brasília em ISO. */
const fromInput = (v: string) => `${v}T03:00:00.000Z`;

/** Itens que pedem ação do titular (atrasado ou começando em até 14 dias, sem agendamento). */
export const pending = (c: Calendar | null) =>
  (c?.calendar ?? []).filter(
    (i) => i.status === "atrasado" || i.status === "lembrete",
  );

/** Lembrete no topo de todas as abas (recarrega a cada 10 min). */
export function useCalendar(onAuthFail: () => void) {
  const [data, setData] = useState<Calendar | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    adminGet<Calendar>("/live-events")
      .then((d) => alive && setData(d))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) onAuthFail();
      });
    const t = setTimeout(() => setN((x) => x + 1), 600_000);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [n, onAuthFail]);
  return { data, refresh: () => setN((x) => x + 1) };
}

export function EventReminder({
  data,
  onOpen,
}: {
  data: Calendar | null;
  onOpen: () => void;
}) {
  const list = pending(data);
  if (list.length === 0) return null;
  const late = list.some((i) => i.status === "atrasado");
  return (
    <div className={`reminder ${late ? "late" : ""}`} role="alert">
      <span className="reminder-icon">{list[0]!.emoji}</span>
      <div>
        <strong>
          {late ? "Evento para ativar agora: " : "Evento chegando: "}
          {list.map((i) => i.title).join(", ")}
        </strong>
        <small>
          {list
            .map((i) =>
              i.status === "atrasado"
                ? `${i.title}: começou ${day(i.suggestedStart)}, termina ${day(i.suggestedEnd)}`
                : `${i.title}: começa ${day(i.suggestedStart)} (em ${i.daysUntil} ${i.daysUntil === 1 ? "dia" : "dias"})`,
            )
            .join(" · ")}
        </small>
      </div>
      <button onClick={onOpen}>Ver e ativar</button>
    </div>
  );
}

function ActivateForm({
  item,
  onDone,
  onError,
}: {
  item: CalendarItem;
  onDone: () => void;
  onError: (m: string) => void;
}) {
  const now = new Date();
  const started = new Date(item.suggestedStart) <= now;
  const [start, setStart] = useState(
    toInput(started ? now.toISOString() : item.suggestedStart),
  );
  const [end, setEnd] = useState(toInput(item.suggestedEnd));
  const [percent, setPercent] = useState(item.profitPercent);
  const [busy, setBusy] = useState(false);
  const startsNow = new Date(fromInput(start)) <= now;
  const submit = async () => {
    setBusy(true);
    try {
      await adminPost("/live-events", {
        theme: item.theme,
        startsAt: startsNow ? now.toISOString() : fromInput(start),
        endsAt: fromInput(end),
        profitPercent: percent,
      });
      onDone();
    } catch (err) {
      onError(String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="activate">
      <label>
        Início
        <input
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        Fim
        <input
          type="date"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
      </label>
      <label>
        Lucro extra
        <span className="pct">
          +
          <input
            type="number"
            min={0}
            max={200}
            step={10}
            value={percent}
            onChange={(e) => setPercent(Number(e.target.value))}
          />
          %
        </span>
      </label>
      <button disabled={busy} onClick={() => void submit()}>
        {startsNow ? "Ativar agora" : "Agendar"}
      </button>
    </div>
  );
}

export function CalendarView(props: ViewProps & { onChanged: () => void }) {
  const { data, reload } = useAdmin<Calendar>("/live-events", props);
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return <p className="muted">Carregando…</p>;
  const refresh = async () => {
    setOpen(null);
    await reload();
    props.onChanged();
  };
  const end = async (ev: LiveEventRow) => {
    const verb = ev.state === "agendado" ? "Cancelar" : "Encerrar agora";
    if (!window.confirm(`${verb} o evento "${ev.title}"?`)) return;
    try {
      await adminPost(`/live-events/${encodeURIComponent(ev.id)}/end`);
      await refresh();
    } catch (err) {
      props.onError(String(err));
    }
  };
  const active = data.events.filter((e) => e.state !== "encerrado");
  const past = data.events.filter((e) => e.state === "encerrado").reverse();
  return (
    <>
      <p className="muted">
        Durante o evento todos os mapas rendem o lucro extra, o jogo mostra o
        efeito animado e, quando o tema tem arte, as cidades aparecem
        enfeitadas. Cada jogador tem 3 metas de faturamento (1 h, 6 h e 24 h da
        renda dele) que pagam 10, 25 e 60 diamantes. O evento começa e termina
        sozinho nas datas agendadas.
      </p>

      {active.length > 0 && (
        <section className="panel">
          <h2>Ligados</h2>
          <div className="live-list">
            {active.map((e) => (
              <div key={e.id} className={`live-card ${e.state}`}>
                <span className="live-emoji">{e.emoji}</span>
                <div>
                  <strong>{e.title}</strong>
                  <small className="muted block">
                    {day(e.startsAt)} → {day(e.endsAt)} · lucro +
                    {e.profitPercent}%
                  </small>
                  <small className="block">
                    {e.state === "ativo" ? (
                      <>
                        <i className="pulse" /> ativo · {e.players} jogadores
                        entraram · {e.claims} metas resgatadas
                      </>
                    ) : (
                      "agendado: começa sozinho"
                    )}
                  </small>
                </div>
                <button className="small ghost" onClick={() => void end(e)}>
                  {e.state === "agendado" ? "Cancelar" : "Encerrar"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel">
        <h2>Calendário</h2>
        <div className="calendar">
          {data.calendar.map((c) => {
            const [label, tone] = STATUS[c.status];
            const canActivate = c.status !== "ativo" && c.status !== "agendado";
            return (
              <div
                key={c.theme}
                className={`cal-row ${c.status}`}
                style={{ borderLeftColor: c.color }}
              >
                <span className="live-emoji">{c.emoji}</span>
                <div className="cal-main">
                  <strong>{c.title}</strong>
                  <small className="muted block">
                    {day(c.suggestedStart)} → {day(c.suggestedEnd)} · lucro +
                    {c.profitPercent}% · {EFFECTS[c.effect] ?? c.effect}
                    {c.hasArt ? " · cidades enfeitadas" : ""}
                  </small>
                </div>
                <span className={`badge ${tone}`}>
                  {label}
                  {c.status === "lembrete" || c.status === "futuro"
                    ? ` · em ${c.daysUntil} d`
                    : ""}
                </span>
                {canActivate && (
                  <button
                    className={`small ${c.status === "futuro" ? "ghost" : ""}`}
                    onClick={() => setOpen(open === c.theme ? null : c.theme)}
                  >
                    {open === c.theme ? "Fechar" : "Ativar…"}
                  </button>
                )}
                {open === c.theme && (
                  <ActivateForm
                    item={c}
                    onDone={() => void refresh()}
                    onError={props.onError}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {past.length > 0 && (
        <section className="panel">
          <h2>Encerrados</h2>
          <table>
            <thead>
              <tr>
                <th>Evento</th>
                <th>Período</th>
                <th className="num">Lucro</th>
                <th className="num">Jogadores</th>
                <th className="num">Metas resgatadas</th>
              </tr>
            </thead>
            <tbody>
              {past.map((e) => (
                <tr key={e.id}>
                  <td>
                    {e.emoji} {e.title}
                  </td>
                  <td>
                    {day(e.startsAt)} → {day(e.endsAt)}
                  </td>
                  <td className="num">+{e.profitPercent}%</td>
                  <td className="num">{e.players}</td>
                  <td className="num">{e.claims}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
