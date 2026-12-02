-- Estatísticas do site feitas em casa: visitas, páginas, cliques e de onde vêm
-- (país, estado e cidade). Sem cookies, sem guardar o IP e sem identificar ninguém.
-- Seguro de rodar mais de uma vez.

create table if not exists public.site_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('view', 'click')),
  path text not null,
  target text,
  referrer text,
  country text,
  region text,
  city text,
  device text,
  new_session boolean not null default false
);

create index if not exists site_events_created_idx
  on public.site_events (created_at desc);
create index if not exists site_events_kind_idx
  on public.site_events (kind, created_at desc);

alter table public.site_events enable row level security;

-- Ninguém escreve direto na tabela; só administradores leem (o painel usa a função abaixo).
drop policy if exists "Admins read site events" on public.site_events;
create policy "Admins read site events"
  on public.site_events for select
  to authenticated
  using (public.is_admin());

-- O site registra cada evento por esta função, que confere e limita o que entra.
create or replace function public.registrar_evento(
  p_kind text,
  p_path text,
  p_target text,
  p_referrer text,
  p_country text,
  p_region text,
  p_city text,
  p_device text,
  p_new_session boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind is null or p_kind not in ('view', 'click') then return; end if;
  if p_path is null or length(p_path) > 200 or left(p_path, 1) <> '/' then return; end if;

  insert into public.site_events
    (kind, path, target, referrer, country, region, city, device, new_session)
  values (
    p_kind,
    left(p_path, 200),
    nullif(left(p_target, 80), ''),
    nullif(left(p_referrer, 120), ''),
    nullif(left(upper(p_country), 2), ''),
    nullif(left(p_region, 10), ''),
    nullif(left(p_city, 80), ''),
    case when p_device in ('mobile', 'tablet', 'desktop') then p_device else null end,
    coalesce(p_new_session, false)
  );
end;
$$;

revoke all on function public.registrar_evento(text, text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.registrar_evento(text, text, text, text, text, text, text, text, boolean) to anon, authenticated;

-- Resumo para o painel (só administradores). Dias contados no horário de Brasília.
create or replace function public.estatisticas_site(p_dias integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  dias integer;
  desde timestamptz;
  resultado jsonb;
begin
  if not public.is_admin() then
    raise exception 'acesso negado' using errcode = '42501';
  end if;

  dias := least(greatest(coalesce(p_dias, 30), 1), 365);
  desde := (date_trunc('day', now() at time zone 'America/Sao_Paulo') - ((dias - 1) * interval '1 day'))
           at time zone 'America/Sao_Paulo';

  with ev as (
    select * from public.site_events where created_at >= desde
  )
  select jsonb_build_object(
    'dias', dias,
    'desde', desde,
    'totais', (
      select jsonb_build_object(
        'visitas', count(*) filter (where kind = 'view' and new_session),
        'paginas_vistas', count(*) filter (where kind = 'view'),
        'cliques', count(*) filter (where kind = 'click')
      ) from ev
    ),
    'por_dia', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'dia', to_char(d.dia, 'YYYY-MM-DD'),
        'visitas', coalesce(x.visitas, 0),
        'paginas_vistas', coalesce(x.paginas_vistas, 0),
        'cliques', coalesce(x.cliques, 0)
      ) order by d.dia), '[]'::jsonb)
      from generate_series(
        (desde at time zone 'America/Sao_Paulo')::date,
        (now() at time zone 'America/Sao_Paulo')::date,
        interval '1 day'
      ) as d(dia)
      left join (
        select (created_at at time zone 'America/Sao_Paulo')::date as dia,
               count(*) filter (where kind = 'view' and new_session) as visitas,
               count(*) filter (where kind = 'view') as paginas_vistas,
               count(*) filter (where kind = 'click') as cliques
        from ev group by 1
      ) x on x.dia = d.dia::date
    ),
    'paginas', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', path, 'total', total) order by total desc), '[]'::jsonb)
      from (select path, count(*) as total from ev where kind = 'view' group by path order by total desc limit 10) t
    ),
    'paises', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(country, '?') as nome, count(*) as total from ev
            where kind = 'view' and new_session group by 1 order by total desc limit 10) t
    ),
    'estados', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select region as nome, count(*) as total from ev
            where kind = 'view' and new_session and country = 'BR' and region is not null
            group by 1 order by total desc limit 12) t
    ),
    'cidades', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'regiao', regiao, 'total', total) order by total desc), '[]'::jsonb)
      from (select city as nome, max(region) as regiao, count(*) as total from ev
            where kind = 'view' and new_session and city is not null
            group by city order by total desc limit 12) t
    ),
    'dispositivos', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(device, '?') as nome, count(*) as total from ev
            where kind = 'view' and new_session group by 1 order by total desc) t
    ),
    'origens', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(referrer, 'direto') as nome, count(*) as total from ev
            where kind = 'view' and new_session group by 1 order by total desc limit 10) t
    ),
    'cliques', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', coalesce(target, '?'), 'total', total) order by total desc), '[]'::jsonb)
      from (select target, count(*) as total from ev where kind = 'click' group by target order by total desc limit 12) t
    )
  ) into resultado;

  return resultado;
end;
$$;

revoke all on function public.estatisticas_site(integer) from public;
grant execute on function public.estatisticas_site(integer) to authenticated;
