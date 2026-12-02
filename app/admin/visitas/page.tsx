import Link from "next/link";
import { BarList, DailyChart, Kpi, type DayStat, type StatRow } from "@/components/admin/Stats";
import {
  countryName,
  deviceName,
  originName,
  stateName,
} from "@/lib/analytics";
import { requireAdminPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Stats = {
  dias: number;
  totais: { visitas: number; paginas_vistas: number; cliques: number };
  por_dia: DayStat[];
  paginas: StatRow[];
  paises: StatRow[];
  estados: StatRow[];
  cidades: StatRow[];
  dispositivos: StatRow[];
  origens: StatRow[];
  cliques: StatRow[];
};

const PERIODS = [7, 30, 90] as const;

type Props = { searchParams: Promise<{ dias?: string }> };

export default async function VisitsPage({ searchParams }: Props) {
  await requireAdminPage("/admin/visitas");
  const { dias } = await searchParams;
  const period = PERIODS.find((p) => String(p) === dias) ?? 30;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("estatisticas_site", { p_dias: period });
  const stats = data as Stats | null;

  return (
    <div>
      <p className="eyebrow">Resultados</p>
      <h1 className="mt-4 text-[clamp(2rem,1.4rem+2vw,2.8rem)]">
        Visitas ao <em>site</em>
      </h1>
      <p className="mb-6 mt-4 max-w-2xl text-[15.5px] text-muted">
        Quantas pessoas entram, por onde chegam e o que clicam. Sem cookies e sem guardar o
        número de IP de ninguém. A cidade é aproximada (vem da região da conexão de internet da
        pessoa). Não contam a equipe logada nem robôs.
      </p>

      <nav aria-label="Período" className="mb-8 flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/admin/visitas?dias=${p}`}
            aria-current={p === period ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-[13px] font-semibold transition-colors ${
              p === period
                ? "border-navy bg-navy text-white"
                : "border-rule-strong bg-white text-ink hover:border-forest"
            }`}
          >
            Últimos {p} dias
          </Link>
        ))}
      </nav>

      {error || !stats ? (
        <div role="alert" className="card max-w-2xl p-6 text-[15px] text-body">
          <p className="font-semibold text-ink">O painel de visitas ainda não foi ativado.</p>
          <p className="mt-2 text-muted">
            Rode o SQL da migration <b>0008</b> no Supabase (projeto do site). Depois disso, as
            visitas passam a aparecer aqui, a partir do primeiro acesso.
          </p>
        </div>
      ) : stats.totais.paginas_vistas === 0 && stats.totais.cliques === 0 ? (
        <div className="card max-w-2xl p-6 text-[15px] text-body">
          <p className="font-semibold text-ink">Ainda sem visitas neste período.</p>
          <p className="mt-2 text-muted">
            As visitas aparecem aqui assim que o primeiro visitante entrar no site. Abrir o site
            logada(o) não conta: teste por uma aba anônima ou pelo celular.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Kpi
              label="Visitas"
              value={stats.totais.visitas}
              hint="Cada pessoa que chegou ao site conta uma vez por visita."
              tone="text-navy"
            />
            <Kpi
              label="Páginas vistas"
              value={stats.totais.paginas_vistas}
              hint="Todas as páginas e matérias abertas."
              tone="text-forest"
            />
            <Kpi
              label="Cliques"
              value={stats.totais.cliques}
              hint="Botões principais, Instagram, WhatsApp, e-mail e links para fora."
              tone="text-coral-ink"
            />
          </div>

          <DailyChart days={stats.por_dia} />

          <div className="grid gap-6 lg:grid-cols-2">
            <BarList
              title="Estados do Brasil"
              hint="De onde vêm as visitas."
              rows={stats.estados}
              format={(row) => stateName(row.nome)}
              empty="Ainda sem visitas com o estado identificado."
            />
            <BarList
              title="Cidades"
              hint="Aproximado, pela região da conexão."
              rows={stats.cidades}
              format={(row) => (row.regiao ? `${row.nome}, ${row.regiao}` : row.nome)}
              color="bg-coral"
            />
            <BarList
              title="Países"
              rows={stats.paises}
              format={(row) => countryName(row.nome)}
              color="bg-sun"
            />
            <BarList
              title="Como chegaram"
              hint="O site de onde veio o link."
              rows={stats.origens}
              format={(row) => originName(row.nome)}
            />
            <BarList title="Páginas mais vistas" rows={stats.paginas} color="bg-navy" />
            <BarList
              title="Cliques"
              hint="O que as pessoas clicaram."
              rows={stats.cliques}
              empty="Ainda sem cliques neste período."
              color="bg-coral"
            />
            <BarList
              title="Aparelhos"
              rows={stats.dispositivos}
              format={(row) => deviceName(row.nome)}
              color="bg-sage"
            />
          </div>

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
