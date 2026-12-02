// Estado de uma matéria (sem dependências de servidor: serve no painel e no site).

type Schedulable = { published: boolean; scheduled_at?: string | null };

// Visível no site: publicada ou agendada cujo horário já chegou.
export function isLive(post: Schedulable, now: number = Date.now()): boolean {
  if (post.published) return true;
  return Boolean(post.scheduled_at) && new Date(post.scheduled_at as string).getTime() <= now;
}

// Agendada para o futuro (ainda escondida).
export function isScheduledAhead(post: Schedulable, now: number = Date.now()): boolean {
  return (
    !post.published &&
    Boolean(post.scheduled_at) &&
    new Date(post.scheduled_at as string).getTime() > now
  );
}
