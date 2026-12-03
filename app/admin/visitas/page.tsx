import VisitsView, { PERIODS, type Stats } from "@/components/admin/VisitsView";
import { requireAdminPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Props = { searchParams: Promise<{ dias?: string }> };

export default async function VisitsPage({ searchParams }: Props) {
  await requireAdminPage("/admin/visitas");
  const { dias } = await searchParams;
  const period = PERIODS.find((p) => String(p.days) === dias) ?? PERIODS[2];

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("estatisticas_site", { p_dias: period.days });

  return (
    <VisitsView
      stats={error ? null : (data as Stats | null)}
      failed={Boolean(error)}
      periodDays={period.days}
      siteUrl={process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://equoterapiagf.com.br"}
    />
  );
}
