// Peças do painel de visitas (só desenho; os números vêm da função estatisticas_site).

export type StatRow = { nome: string; total: number; regiao?: string | null };

export type DayStat = {
  dia: string; // AAAA-MM-DD
  visitas: number;
  paginas_vistas: number;
  cliques: number;
};

const nf = new Intl.NumberFormat("pt-BR");

export function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  tone: string;
}) {
  return (
    <div className="card p-5">
      <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-2 font-display text-[2.4rem] font-bold leading-none tracking-tight ${tone}`}>
        {nf.format(value)}
      </p>
      <p className="mt-2 text-[13px] leading-snug text-muted">{hint}</p>
    </div>
  );
}

export function BarList({
  title,
  hint,
  rows,
  format,
  empty = "Ainda sem dados neste período.",
  color = "bg-forest",
}: {
  title: string;
  hint?: string;
  rows: StatRow[];
  format?: (row: StatRow) => string;
  empty?: string;
  color?: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.total));
  const sum = rows.reduce((acc, row) => acc + row.total, 0) || 1;

  return (
    <section className="card flex flex-col gap-3 p-5 md:p-6">
      <div>
        <h2 className="font-display text-[1.05rem] font-semibold text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-[12.5px] text-muted">{hint}</p>}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((row) => (
            <li key={`${row.nome}-${row.regiao ?? ""}`} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-ink">{format ? format(row) : row.nome}</span>
                <span className="shrink-0 tabular-nums text-muted">
                  <b className="font-semibold text-ink">{nf.format(row.total)}</b>{" "}
                  <span className="text-[12px]">({Math.round((row.total / sum) * 100)}%)</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sage-soft">
                <div
                  className={`h-full rounded-full ${color}`}
                  style={{ width: `${Math.max(3, (row.total / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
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

// Barras por dia: a barra clara é o total de páginas vistas; a escura, as visitas.
export function DailyChart({ days }: { days: DayStat[] }) {
  const width = 720;
  const height = 230;
  const left = 36;
  const bottom = 28;
  const top = 12;
  const plotW = width - left - 8;
  const plotH = height - bottom - top;
  const max = niceMax(Math.max(1, ...days.map((d) => d.paginas_vistas)));
  const slot = plotW / Math.max(1, days.length);
  const barW = Math.max(2, Math.min(26, slot * 0.7));
  const labelEvery = Math.ceil(days.length / 8);
  const y = (value: number) => top + plotH - (value / max) * plotH;
  const ticks = [0, 0.5, 1].map((fraction) => Math.round(max * fraction));

  return (
    <figure className="card p-5 md:p-6">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-[1.05rem] font-semibold text-ink">Dia a dia</h2>
        <span className="flex items-center gap-4 text-[12.5px] text-muted">
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-navy" /> Visitas
          </span>
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-sage" /> Páginas vistas
          </span>
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Gráfico de visitas e páginas vistas por dia"
        className="mt-3 w-full"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke="var(--rule)" strokeWidth="1" />
            <text x={left - 6} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
              {tick}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = left + slot * i + (slot - barW) / 2;
          return (
            <g key={d.dia}>
              <title>{`${shortDay(d.dia)}: ${d.visitas} visitas, ${d.paginas_vistas} páginas vistas, ${d.cliques} cliques`}</title>
              <rect
                x={x}
                y={y(d.paginas_vistas)}
                width={barW}
                height={Math.max(0, top + plotH - y(d.paginas_vistas))}
                rx="2"
                fill="var(--sage)"
              />
              <rect
                x={x + barW * 0.2}
                y={y(Math.min(d.visitas, d.paginas_vistas))}
                width={barW * 0.6}
                height={Math.max(0, top + plotH - y(Math.min(d.visitas, d.paginas_vistas)))}
                rx="2"
                fill="var(--navy)"
              />
              {i % labelEvery === 0 && (
                <text
                  x={x + barW / 2}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--muted)"
                >
                  {shortDay(d.dia)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
