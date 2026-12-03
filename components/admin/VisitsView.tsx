import Link from "next/link";
import LinkBuilder from "@/components/admin/LinkBuilder";
import {
  ActivityTable,
  BarList,
  DailyChart,
  HourChart,
  Kpi,
  MiniStat,
  SectionTitle,
  WeekdayChart,
  type Activity,
  type DayStat,
  type StatRow,
} from "@/components/admin/Stats";
import {
  countryName,
  deviceName,
  formatDuration,
  macroRegions,
  originName,
  stateName,
  timeAgo,
  unknownName,
  WEEKDAYS,
} from "@/lib/analytics";

export type Totals = { visitas: number; paginas_vistas: number; cliques: number };

export type Stats = {
  dias: number;
  totais: Totals;
  anterior?: Totals;
  hoje?: Totals;
  ontem?: Totals;
  agora?: number;
  tempo_medio?: number | null;
  por_dia: DayStat[];
  por_hora?: { hora: number; visitas: number; paginas_vistas: number }[];
  por_dia_semana?: { dia: number; visitas: number; paginas_vistas: number }[];
  paginas?: StatRow[];
  entradas?: StatRow[];
  materias?: StatRow[];
  paises?: StatRow[];
  estados?: StatRow[];
  cidades?: StatRow[];
  dispositivos?: StatRow[];
  navegadores?: StatRow[];
  sistemas?: StatRow[];
  origens?: StatRow[];
  campanhas?: StatRow[];
  cliques?: StatRow[];
  cliques_por_pagina?: StatRow[];
  ultimos?: Activity[];
};

export const PERIODS = [
  { days: 1, label: "Hoje" },
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
] as const;

const percent = (part: number, whole: number) =>
  whole > 0 ? `${(Math.round((part / whole) * 1000) / 10).toLocaleString("pt-BR")}%` : "—";

export default function VisitsView({
  stats,
  failed,
  periodDays,
  siteUrl,
}: {
  stats: Stats | null;
  failed: boolean;
  periodDays: number;
  siteUrl: string;
}) {
  const period = PERIODS.find((p) => p.days === periodDays) ?? PERIODS[2];

  const comparisonLabel = period.days === 1 ? "ontem" : "o período anterior";
  const needsUpgrade = stats && stats.por_hora === undefined;

  return (
    <div>
      <p className="eyebrow">Resultados</p>
      <h1 className="mt-4 text-[clamp(2rem,1.4rem+2vw,2.8rem)]">
        Visitas ao <em>site</em>
      </h1>
      <p className="mb-6 mt-4 max-w-2xl text-[15.5px] text-muted">
        Quantas pessoas entram, por onde chegam, o que leem e o que clicam. Sem cookies e sem
        guardar o número de IP de ninguém. A cidade é aproximada (vem da região da conexão de
        internet da pessoa). Não contam a equipe logada nem robôs.
      </p>

      <nav aria-label="Período" className="mb-8 flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Link
            key={p.days}
            href={`/admin/visitas?dias=${p.days}`}
            aria-current={p.days === period.days ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-[13px] font-semibold transition-colors ${
              p.days === period.days
                ? "border-navy bg-navy text-white"
                : "border-rule-strong bg-white text-ink hover:border-forest"
            }`}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      {failed || !stats ? (
        <div role="alert" className="card max-w-2xl p-6 text-[15px] text-body">
          <p className="font-semibold text-ink">O painel de visitas ainda não foi ativado.</p>
          <p className="mt-2 text-muted">
            Rode o SQL das migrations <b>0008</b> e <b>0009</b> no Supabase (projeto do site).
            Depois disso, as visitas passam a aparecer aqui, a partir do primeiro acesso.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {needsUpgrade && (
            <div role="note" className="card max-w-2xl border-gold/50 bg-butter p-5 text-[14.5px] text-body">
              <p className="font-semibold text-ink">Faltam os dados mais detalhados.</p>
              <p className="mt-1.5">
                Para ver horários, navegadores, campanhas, matérias mais lidas e a comparação com
                o período anterior, rode o SQL da migration <b>0009</b> no Supabase.
              </p>
            </div>
          )}

          {stats.hoje && stats.ontem && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <MiniStat
                label="Agora"
                value={stats.agora ?? 0}
                detail="páginas vistas nos últimos 30 minutos"
              />
              <MiniStat
                label="Hoje"
                value={stats.hoje.visitas}
                detail={`visitas · ${stats.hoje.paginas_vistas} páginas vistas · ${stats.hoje.cliques} cliques`}
              />
              <MiniStat
                label="Ontem"
                value={stats.ontem.visitas}
                detail={`visitas · ${stats.ontem.paginas_vistas} páginas vistas · ${stats.ontem.cliques} cliques`}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Kpi
              label="Visitas"
              value={stats.totais.visitas}
              previous={stats.anterior?.visitas}
              hint={`vs. ${comparisonLabel}`}
              tone="text-navy"
            />
            <Kpi
              label="Páginas vistas"
              value={stats.totais.paginas_vistas}
              previous={stats.anterior?.paginas_vistas}
              hint={`vs. ${comparisonLabel}`}
              tone="text-forest"
            />
            <Kpi
              label="Cliques"
              value={stats.totais.cliques}
              previous={stats.anterior?.cliques}
              hint={`vs. ${comparisonLabel}`}
              tone="text-coral-ink"
            />
            <Kpi
              label="Páginas por visita"
              value={0}
              text={
                stats.totais.visitas > 0
                  ? (stats.totais.paginas_vistas / stats.totais.visitas).toLocaleString("pt-BR", {
                      maximumFractionDigits: 1,
                    })
                  : "—"
              }
              hint="Quanto cada pessoa navega."
              tone="text-navy"
            />
            <Kpi
              label="Tempo médio na página"
              value={0}
              text={formatDuration(stats.tempo_medio)}
              hint="Só com a aba à vista."
              tone="text-forest"
            />
            <Kpi
              label="Cliques por visita"
              value={0}
              text={percent(stats.totais.cliques, stats.totais.visitas)}
              hint="Botões, redes sociais e contato."
              tone="text-coral-ink"
            />
          </div>

          {stats.totais.paginas_vistas === 0 && stats.totais.cliques === 0 && (
            <div className="card max-w-2xl p-6 text-[15px] text-body">
              <p className="font-semibold text-ink">Ainda sem visitas neste período.</p>
              <p className="mt-2 text-muted">
                As visitas aparecem aqui assim que o primeiro visitante entrar no site. Abrir o
                site logada(o) não conta: teste por uma aba anônima ou pelo celular.
              </p>
            </div>
          )}

          <DailyChart days={stats.por_dia} />

          {stats.por_hora && stats.por_dia_semana && (
            <>
              <SectionTitle hint="Para escolher o melhor dia e a melhor hora de postar uma matéria ou divulgar nas redes.">
                Quando acessam
              </SectionTitle>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <HourChart hours={stats.por_hora} />
                <WeekdayChart days={stats.por_dia_semana} names={WEEKDAYS} />
              </div>
            </>
          )}

          <SectionTitle hint="Contam as visitas (uma por pessoa a cada acesso).">
            De onde vêm
          </SectionTitle>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <BarList
              title="Regiões do Brasil"
              rows={macroRegions(stats.estados ?? [])}
              empty="Ainda sem visitas com o estado identificado."
              color="bg-forest"
            />
            <BarList
              title="Estados"
              rows={stats.estados ?? []}
              format={(row) => stateName(row.nome)}
              empty="Ainda sem visitas com o estado identificado."
            />
            <BarList
              title="Cidades"
              hint="Aproximado, pela região da conexão."
              rows={stats.cidades ?? []}
              format={(row) => (row.regiao ? `${row.nome}, ${row.regiao}` : row.nome)}
              color="bg-coral"
            />
            <BarList
              title="Países"
              rows={stats.paises ?? []}
              format={(row) => countryName(row.nome)}
              color="bg-sun"
            />
          </div>

          <SectionTitle hint="De qual site, rede social ou divulgação veio cada visita.">
            Como chegam
          </SectionTitle>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <BarList
              title="Origem das visitas"
              rows={stats.origens ?? []}
              format={(row) => originName(row.nome)}
            />
            <BarList
              title="Campanhas (links rastreáveis)"
              hint="Aparecem quando alguém entra por um link criado abaixo."
              rows={stats.campanhas ?? []}
              empty="Ainda sem visitas por link rastreável. Crie um link abaixo e use na sua divulgação."
              color="bg-coral"
            />
          </div>
          <LinkBuilder siteUrl={siteUrl} />

          <SectionTitle hint="O tempo é a média de quanto a pessoa ficou com a página à vista.">
            O que leem
          </SectionTitle>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <BarList
              title="Matérias mais lidas"
              rows={stats.materias ?? []}
              empty="Ainda sem leituras de matérias neste período."
              detail={(row) => (row.tempo ? `${formatDuration(row.tempo)} de leitura` : null)}
              color="bg-navy"
            />
            <BarList
              title="Páginas mais vistas"
              rows={stats.paginas ?? []}
              detail={(row) => (row.tempo ? formatDuration(row.tempo) : null)}
              color="bg-navy"
            />
            <BarList
              title="Páginas de entrada"
              hint="Por qual página as pessoas começam a visita."
              rows={stats.entradas ?? []}
              color="bg-sage"
            />
          </div>

          <SectionTitle>O que clicam</SectionTitle>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <BarList
              title="Cliques"
              hint="Botões principais, Instagram, WhatsApp, e-mail e links para fora."
              rows={stats.cliques ?? []}
              empty="Ainda sem cliques neste período."
              color="bg-coral"
            />
            <BarList
              title="Em que página clicam"
              rows={stats.cliques_por_pagina ?? []}
              empty="Ainda sem cliques neste período."
              color="bg-coral"
            />
          </div>

          <SectionTitle>Aparelhos</SectionTitle>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <BarList
              title="Aparelho"
              rows={stats.dispositivos ?? []}
              format={(row) => deviceName(row.nome)}
              color="bg-sage"
            />
            <BarList
              title="Navegador"
              hint="O Instagram e o Facebook contam à parte."
              rows={stats.navegadores ?? []}
              format={(row) => unknownName(row.nome)}
              color="bg-sage"
            />
            <BarList
              title="Sistema"
              rows={stats.sistemas ?? []}
              format={(row) => unknownName(row.nome)}
              color="bg-sage"
            />
          </div>

          {stats.ultimos && (
            <ActivityTable
              rows={stats.ultimos}
              ago={(iso) => timeAgo(iso)}
              device={deviceName}
              place={(row) => {
                const pieces = [
                  row.cidade,
                  row.pais === "BR" || !row.pais
                    ? row.regiao && (row.cidade ? row.regiao : stateName(row.regiao))
                    : countryName(row.pais),
                ].filter(Boolean);
                return pieces.length ? pieces.join(", ") : "Não identificado";
              }}
            />
          )}

          <p className="max-w-2xl text-[13px] leading-relaxed text-muted">
            Para saber o que as pessoas pesquisaram no Google antes de chegar ao site (e quantas
            vezes ele apareceu nas buscas), use o{" "}
            <a
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-forest underline underline-offset-4"
            >
              Google Search Console
            </a>
            .
          </p>
        </div>
      )}
    </div>
  );
}
