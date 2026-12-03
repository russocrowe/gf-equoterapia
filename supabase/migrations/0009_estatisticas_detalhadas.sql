-- Painel de visitas mais completo: navegador, sistema, campanhas (links com utm), tempo na página,
-- comparação com o período anterior, horários, dias da semana, matérias mais lidas e últimas
-- atividades. Seguro de rodar mais de uma vez; não apaga nada.

alter table public.site_events
  add column if not exists browser text,
  add column if not exists os text,
  add column if not exists campaign text,
  add column if not exists seconds integer;

alter table public.site_events drop constraint if exists site_events_kind_check;
alter table public.site_events
  add constraint site_events_kind_check check (kind in ('view', 'click', 'time'));

-- Registro de eventos (versão completa). A versão antiga continua existindo.
create or replace function public.registrar_evento(
  p_kind text,
  p_path text,
  p_target text,
  p_referrer text,
  p_country text,
  p_region text,
  p_city text,
  p_device text,
  p_new_session boolean,
  p_browser text,
  p_os text,
  p_campaign text,
  p_seconds integer
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind is null or p_kind not in ('view', 'click', 'time') then return; end if;
  if p_path is null or length(p_path) > 200 or left(p_path, 1) <> '/' then return; end if;
  if p_kind = 'time' and (p_seconds is null or p_seconds < 1 or p_seconds > 3600) then return; end if;

  insert into public.site_events
    (kind, path, target, referrer, country, region, city, device, new_session,
     browser, os, campaign, seconds)
  values (
    p_kind,
    left(p_path, 200),
    nullif(left(p_target, 80), ''),
    nullif(left(p_referrer, 120), ''),
    nullif(left(upper(p_country), 2), ''),
    nullif(left(p_region, 10), ''),
    nullif(left(p_city, 80), ''),
    case when p_device in ('mobile', 'tablet', 'desktop') then p_device else null end,
    coalesce(p_new_session, false),
    nullif(left(p_browser, 40), ''),
    nullif(left(p_os, 40), ''),
    nullif(left(p_campaign, 120), ''),
    case when p_kind = 'time' then p_seconds else null end
  );
end;
$$;

revoke all on function public.registrar_evento(text, text, text, text, text, text, text, text, boolean, text, text, text, integer) from public;
grant execute on function public.registrar_evento(text, text, text, text, text, text, text, text, boolean, text, text, text, integer) to anon, authenticated;

-- Resumo completo para o painel (só administradores). Dias no horário de Brasília.
create or replace function public.estatisticas_site(p_dias integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  dias integer;
  hoje_ini timestamptz;
  ontem_ini timestamptz;
  desde timestamptz;
  anterior_desde timestamptz;
  resultado jsonb;
begin
  if not public.is_admin() then
    raise exception 'acesso negado' using errcode = '42501';
  end if;

  dias := least(greatest(coalesce(p_dias, 30), 1), 365);
  hoje_ini := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  ontem_ini := hoje_ini - interval '1 day';
  desde := hoje_ini - ((dias - 1) * interval '1 day');
  anterior_desde := desde - (dias * interval '1 day');

  with ev as (
    select * from public.site_events where created_at >= anterior_desde
  ),
  cur as (
    select * from ev where created_at >= desde
  ),
  prev as (
    select * from ev where created_at < desde
  )
  select jsonb_build_object(
    'dias', dias,
    'desde', desde,
    'totais', (
      select jsonb_build_object(
        'visitas', count(*) filter (where kind = 'view' and new_session),
        'paginas_vistas', count(*) filter (where kind = 'view'),
        'cliques', count(*) filter (where kind = 'click')
      ) from cur
    ),
    'anterior', (
      select jsonb_build_object(
        'visitas', count(*) filter (where kind = 'view' and new_session),
        'paginas_vistas', count(*) filter (where kind = 'view'),
        'cliques', count(*) filter (where kind = 'click')
      ) from prev
    ),
    'hoje', (
      select jsonb_build_object(
        'visitas', count(*) filter (where kind = 'view' and new_session),
        'paginas_vistas', count(*) filter (where kind = 'view'),
        'cliques', count(*) filter (where kind = 'click')
      ) from ev where created_at >= hoje_ini
    ),
    'ontem', (
      select jsonb_build_object(
        'visitas', count(*) filter (where kind = 'view' and new_session),
        'paginas_vistas', count(*) filter (where kind = 'view'),
        'cliques', count(*) filter (where kind = 'click')
      ) from ev where created_at >= ontem_ini and created_at < hoje_ini
    ),
    'agora', (
      select count(*) from public.site_events
      where kind = 'view' and created_at >= now() - interval '30 minutes'
    ),
    'tempo_medio', (
      select round(avg(seconds))::int from cur
      where kind = 'time' and seconds between 1 and 1800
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
        from cur group by 1
      ) x on x.dia = d.dia::date
    ),
    'por_hora', (
      select jsonb_agg(jsonb_build_object(
        'hora', h.hora,
        'visitas', coalesce(x.visitas, 0),
        'paginas_vistas', coalesce(x.paginas_vistas, 0)
      ) order by h.hora)
      from generate_series(0, 23) as h(hora)
      left join (
        select extract(hour from created_at at time zone 'America/Sao_Paulo')::int as hora,
               count(*) filter (where kind = 'view' and new_session) as visitas,
               count(*) filter (where kind = 'view') as paginas_vistas
        from cur group by 1
      ) x on x.hora = h.hora
    ),
    'por_dia_semana', (
      select jsonb_agg(jsonb_build_object(
        'dia', s.dia,
        'visitas', coalesce(x.visitas, 0),
        'paginas_vistas', coalesce(x.paginas_vistas, 0)
      ) order by s.dia)
      from generate_series(0, 6) as s(dia)
      left join (
        select extract(dow from created_at at time zone 'America/Sao_Paulo')::int as dia,
               count(*) filter (where kind = 'view' and new_session) as visitas,
               count(*) filter (where kind = 'view') as paginas_vistas
        from cur group by 1
      ) x on x.dia = s.dia
    ),
    'paginas', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', path, 'total', total, 'tempo', tempo) order by total desc), '[]'::jsonb)
      from (
        select c.path, count(*) as total,
               (select round(avg(t.seconds))::int from cur t
                 where t.kind = 'time' and t.path = c.path and t.seconds between 1 and 1800) as tempo
        from cur c where c.kind = 'view' group by c.path order by total desc limit 12
      ) t
    ),
    'entradas', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', path, 'total', total) order by total desc), '[]'::jsonb)
      from (select path, count(*) as total from cur where kind = 'view' and new_session
            group by path order by total desc limit 8) t
    ),
    'materias', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'caminho', caminho, 'total', total, 'tempo', tempo) order by total desc), '[]'::jsonb)
      from (
        select coalesce(p.title, c.path) as nome, c.path as caminho, count(*) as total,
               (select round(avg(t.seconds))::int from cur t
                 where t.kind = 'time' and t.path = c.path and t.seconds between 1 and 1800) as tempo
        from cur c
        left join public.posts p on c.path = '/blog/' || p.slug
        where c.kind = 'view' and c.path like '/blog/%'
        group by 1, 2 order by total desc limit 10
      ) t
    ),
    'paises', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(country, '?') as nome, count(*) as total from cur
            where kind = 'view' and new_session group by 1 order by total desc limit 10) t
    ),
    'estados', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select region as nome, count(*) as total from cur
            where kind = 'view' and new_session and country = 'BR' and region is not null
            group by 1 order by total desc limit 27) t
    ),
    'cidades', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'regiao', regiao, 'total', total) order by total desc), '[]'::jsonb)
      from (select city as nome, max(region) as regiao, count(*) as total from cur
            where kind = 'view' and new_session and city is not null
            group by city order by total desc limit 15) t
    ),
    'dispositivos', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(device, '?') as nome, count(*) as total from cur
            where kind = 'view' and new_session group by 1 order by total desc) t
    ),
    'navegadores', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(browser, '?') as nome, count(*) as total from cur
            where kind = 'view' and new_session group by 1 order by total desc limit 8) t
    ),
    'sistemas', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(os, '?') as nome, count(*) as total from cur
            where kind = 'view' and new_session group by 1 order by total desc limit 8) t
    ),
    'origens', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(referrer, 'direto') as nome, count(*) as total from cur
            where kind = 'view' and new_session group by 1 order by total desc limit 10) t
    ),
    'campanhas', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'total', total) order by total desc), '[]'::jsonb)
      from (select campaign as nome, count(*) as total from cur
            where kind = 'view' and new_session and campaign is not null
            group by 1 order by total desc limit 10) t
    ),
    'cliques', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', coalesce(target, '?'), 'total', total) order by total desc), '[]'::jsonb)
      from (select target, count(*) as total from cur where kind = 'click' group by target order by total desc limit 12) t
    ),
    'cliques_por_pagina', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', path, 'total', total) order by total desc), '[]'::jsonb)
      from (select path, count(*) as total from cur where kind = 'click' group by path order by total desc limit 8) t
    ),
    'ultimos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'quando', created_at, 'tipo', kind, 'caminho', path, 'alvo', target,
        'cidade', city, 'regiao', region, 'pais', country, 'aparelho', device, 'origem', referrer
      ) order by created_at desc), '[]'::jsonb)
      from (select * from public.site_events where kind in ('view', 'click')
            order by created_at desc limit 25) t
    )
  ) into resultado;

  return resultado;
end;
$$;

revoke all on function public.estatisticas_site(integer) from public;
grant execute on function public.estatisticas_site(integer) to authenticated;
