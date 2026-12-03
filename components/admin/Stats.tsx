import { delta } from "@/lib/analytics";

// Peças do painel de visitas (só desenho; os números vêm da função estatisticas_site).

export type StatRow = {
  nome: string;
  total: number;
  regiao?: string | null;
  tempo?: number | null;
  caminho?: string;
};

export type DayStat = {
  dia: string; // AAAA-MM-DD
  visitas: number;
  paginas_vistas: number;
  cliques: number;
};

const nf = new Intl.NumberFormat("pt-BR");

const deltaTone = {
  up: "bg-sage-soft text-forest",
  down: "bg-coral-soft text-coral-ink",
  flat: "bg-sand-soft text-body",
  none: "bg-transparent text-muted",
} as const;

export function Kpi({
  label,
  value,
  hint,
  tone,
  previous,
  text,
}: {
  label: string;
  value: number;
  hint: string;
  tone: string;
  // Valor do período anterior (para mostrar a variação).
  previous?: number;
  // Texto no lugar do número (ex.: "1 min 20 s").
  text?: string;
}) {
  const change = previous === undefined ? null : delta(value, previous);
  return (
    <div className="card p-5">
      <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-2 font-display text-[2.2rem] font-bold leading-none tracking-tight ${tone}`}>
        {text ?? nf.format(value)}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[13px] leading-snug text-muted">
        {change && (
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${deltaTone[change.tone]}`}>
            {change.tone === "up" ? "▲ " : change.tone === "down" ? "▼ " : ""}
            {change.text}
          </span>
        )}
        <span>{hint}</span>
      </div>
    </div>
  );
}

// Número pequeno, para a faixa "agora / hoje / ontem".
export function MiniStat({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail?: string;
}) {
  return (
    <div className="card flex items-baseline justify-between gap-4 px-5 py-4">
      <div>
        <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
        {detail && <p className="mt-0.5 text-[12.5px] text-muted">{detail}</p>}
      </div>
      <p className="font-display text-[1.8rem] font-bold leading-none text-navy">{nf.format(value)}</p>
    </div>
  );
}

export function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mt-4">
      <h2 className="font-display text-[1.35rem] font-semibold text-ink">{children}</h2>
      {hint && <p className="mt-1 max-w-2xl text-[13.5px] text-muted">{hint}</p>}
    </div>
  );
}

export function BarList({
  title,
  hint,
  rows,
  format,
  detail,
  empty = "Ainda sem dados neste período.",
  color = "bg-forest",
}: {
  title: string;
  hint?: string;
  rows: StatRow[];
  format?: (row: StatRow) => string;
  // Texto extra ao lado do número (ex.: tempo médio na página).
  detail?: (row: StatRow) => string | null;
  empty?: string;
  color?: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.total));
  const sum = rows.reduce((acc, row) => acc + row.total, 0) || 1;

  return (
    <section className="card flex min-w-0 flex-col gap-3 p-5 md:p-6">
      <div>
        <h3 className="font-display text-[1.05rem] font-semibold text-ink">{title}</h3>
        {hint && <p className="mt-0.5 text-[12.5px] text-muted">{hint}</p>}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((row) => {
            const extra = detail?.(row);
            return (
              <li key={`${row.nome}-${row.regiao ?? ""}`} className="text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-ink" title={format ? format(row) : row.nome}>
                    {format ? format(row) : row.nome}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted">
                    <b className="font-semibold text-ink">{nf.format(row.total)}</b>{" "}
                    <span className="text-[12px]">({Math.round((row.total / sum) * 100)}%)</span>
                    {extra ? <span className="ml-2 text-[12px]">· {extra}</span> : null}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sage-soft">
                  <div
                    className={`h-full rounded-full ${color}`}
                    style={{ width: `${Math.max(3, (row.total / max) * 100)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function niceMax(value: number): number {
  if (value <= 5) return 5;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = magnitude / 2;
  return Math.ceil(value / step) * step;
}

const shortDay = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

type BarItem = { label: string; sub: number; main: number; tip: string };

// Barras com duas séries: a clara é o total (páginas vistas); a escura, as visitas.
function Bars({
  items,
  labelEvery,
  height = 230,
  ariaLabel,
}: {
  items: BarItem[];
  labelEvery: number;
  height?: number;
  ariaLabel: string;
}) {
  const width = 720;
  const left = 36;
  const bottom = 28;
  const top = 12;
  const plotW = width - left - 8;
  const plotH = height - bottom - top;
  const max = niceMax(Math.max(1, ...items.map((d) => d.sub)));
  const slot = plotW / Math.max(1, items.length);
  const barW = Math.max(2, Math.min(26, slot * 0.7));
  const y = (value: number) => top + plotH - (value / max) * plotH;
  const ticks = [0, 0.5, 1].map((fraction) => Math.round(max * fraction));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} className="mt-3 w-full">
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke="var(--rule)" strokeWidth="1" />
          <text x={left - 6} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
            {tick}
          </text>
        </g>
      ))}
      {items.map((d, i) => {
        const x = left + slot * i + (slot - barW) / 2;
        const main = Math.min(d.main, d.sub);
        return (
          <g key={`${d.label}-${i}`}>
            <title>{d.tip}</title>
            <rect
              x={x}
              y={y(d.sub)}
              width={barW}
              height={Math.max(0, top + plotH - y(d.sub))}
              rx="2"
              fill="var(--sage)"
            />
            <rect
              x={x + barW * 0.2}
              y={y(main)}
              width={barW * 0.6}
              height={Math.max(0, top + plotH - y(main))}
              rx="2"
              fill="var(--navy)"
            />
            {i % labelEvery === 0 && (
              <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function ChartCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="card min-w-0 p-5 md:p-6">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h3 className="font-display text-[1.05rem] font-semibold text-ink">{title}</h3>
          {hint && <p className="mt-0.5 text-[12.5px] text-muted">{hint}</p>}
        </div>
        <span className="flex items-center gap-4 text-[12.5px] text-muted">
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-navy" /> Visitas
          </span>
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-sage" /> Páginas vistas
          </span>
        </span>
      </figcaption>
      {children}
    </figure>
  );
}

export function DailyChart({ days }: { days: DayStat[] }) {
  const items = days.map((d) => ({
    label: shortDay(d.dia),
    sub: d.paginas_vistas,
    main: d.visitas,
    tip: `${shortDay(d.dia)}: ${d.visitas} visitas, ${d.paginas_vistas} páginas vistas, ${d.cliques} cliques`,
  }));
  return (
    <ChartCard title="Dia a dia">
      <Bars
        items={items}
        labelEvery={Math.ceil(days.length / 8)}
        ariaLabel="Gráfico de visitas e páginas vistas por dia"
      />
    </ChartCard>
  );
}

export function HourChart({ hours }: { hours: { hora: number; visitas: number; paginas_vistas: number }[] }) {
  const items = hours.map((h) => ({
    label: `${h.hora}h`,
    sub: h.paginas_vistas,
    main: h.visitas,
    tip: `${h.hora}h: ${h.visitas} visitas, ${h.paginas_vistas} páginas vistas`,
  }));
  return (
    <ChartCard title="Em que horas acessam" hint="Horário de Brasília, somando todo o período.">
      <Bars items={items} labelEvery={3} height={200} ariaLabel="Acessos por hora do dia" />
    </ChartCard>
  );
}

export function WeekdayChart({
  days,
  names,
}: {
  days: { dia: number; visitas: number; paginas_vistas: number }[];
  names: string[];
}) {
  const items = days.map((d) => ({
    label: names[d.dia] ?? String(d.dia),
    sub: d.paginas_vistas,
    main: d.visitas,
    tip: `${names[d.dia]}: ${d.visitas} visitas, ${d.paginas_vistas} páginas vistas`,
  }));
  return (
    <ChartCard title="Em que dias da semana" hint="Somando todo o período.">
      <Bars items={items} labelEvery={1} height={200} ariaLabel="Acessos por dia da semana" />
    </ChartCard>
  );
}

export type Activity = {
  quando: string;
  tipo: "view" | "click";
  caminho: string;
  alvo: string | null;
  cidade: string | null;
  regiao: string | null;
  pais: string | null;
  aparelho: string | null;
  origem: string | null;
};

export function ActivityTable({
  rows,
  ago,
  place,
  device,
}: {
  rows: Activity[];
  ago: (iso: string) => string;
  place: (row: Activity) => string;
  device: (name: string) => string;
}) {
  return (
    <section className="card overflow-hidden">
      <div className="p-5 pb-3 md:p-6 md:pb-3">
        <h3 className="font-display text-[1.05rem] font-semibold text-ink">Últimas atividades</h3>
        <p className="mt-0.5 text-[12.5px] text-muted">
          As 25 mais recentes, para ver o site funcionando em tempo real.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 pb-6 text-sm text-muted md:px-6">Ainda sem atividade.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-y border-rule bg-sand-soft text-[11.5px] uppercase tracking-[0.1em] text-muted">
                <th className="px-5 py-2 font-bold md:px-6">Quando</th>
                <th className="px-3 py-2 font-bold">O quê</th>
                <th className="px-3 py-2 font-bold">Onde</th>
                <th className="px-3 py-2 font-bold">Aparelho</th>
                <th className="px-3 py-2 font-bold md:pr-6">Chegou por</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={`${row.quando}-${i}`} className="border-b border-rule last:border-0">
                  <td className="whitespace-nowrap px-5 py-2.5 text-muted md:px-6" title={row.quando}>
                    {ago(row.quando)}
                  </td>
                  <td className="px-3 py-2.5 text-ink">
                    {row.tipo === "click" ? (
                      <>
                        <span className="mr-1.5 rounded-full bg-coral-soft px-2 py-0.5 text-[11px] font-bold text-coral-ink">
                          clique
                        </span>
                        {row.alvo ?? row.caminho}
                      </>
                    ) : (
                      <>
                        <span className="mr-1.5 rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-bold text-forest">
                          página
                        </span>
                        {row.caminho}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-body">{place(row)}</td>
                  <td className="px-3 py-2.5 text-body">{row.aparelho ? device(row.aparelho) : "—"}</td>
                  <td className="px-3 py-2.5 text-body md:pr-6">{row.origem ?? "direto"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
