-- Matérias agendadas: a matéria fica escondida até o horário marcado e, nessa hora,
-- aparece sozinha no site (sem cron, sem robô: a leitura pública compara com o horário).
-- Seguro de rodar mais de uma vez; não altera nem apaga nada que já existe.

alter table public.posts
  add column if not exists scheduled_at timestamptz;

create index if not exists posts_scheduled_idx
  on public.posts (scheduled_at)
  where scheduled_at is not null;

-- Leitura pública: publicadas OU agendadas cujo horário já chegou.
drop policy if exists "Public can read published posts" on public.posts;
create policy "Public can read published posts"
  on public.posts for select
  using (
    published = true
    or (scheduled_at is not null and scheduled_at <= now())
  );
