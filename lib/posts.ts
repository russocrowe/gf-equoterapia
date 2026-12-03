import { createClient as createServerSupabase } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export { isLive, isScheduledAhead } from "@/lib/post-status";

export type Post = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  read_minutes: number;
  cover_image: string | null;
  featured: boolean;
  published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_name: string | null;
  author_role: string | null;
  reviewed_by: string | null;
  reviewed_role: string | null;
  tags: string[];
  // Pode faltar até a migration 0006 rodar; ausente equivale a "mostrar".
  show_category?: boolean | null;
  // Horário em que a matéria aparece sozinha no site (ausente até a migration 0007).
  scheduled_at?: string | null;
};

export type PostInput = {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  read_minutes: number;
  cover_image?: string | null;
  featured: boolean;
  published: boolean;
  author_name?: string | null;
  author_role?: string | null;
  reviewed_by?: string | null;
  reviewed_role?: string | null;
  tags?: string[];
  show_category?: boolean;
  // Agendamento: texto ISO marca o horário; null desmarca; ausente deixa como está.
  scheduled_at?: string | null;
};

// Categoria que deve aparecer no site (vazia quando está escondida ou em branco).
export function visibleCategory(
  post: Pick<Post, "category" | "show_category">,
): string {
  return post.show_category === false ? "" : (post.category ?? "").trim();
}

export function estimateReadMinutes(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export const POSTS_TAG = "posts";

// Leitura pública das matérias: sem cookies (assim as páginas podem ficar em cache) e com cache
// de 1 minuto. Ao publicar, agendar ou editar no painel o cache é limpo na hora; o minuto só
// importa para uma matéria agendada aparecer no horário (sem ninguém clicar em nada).
async function fetchLivePosts(extra: string): Promise<Post[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return [];

  // Horário arredondado ao minuto: mantém a mesma chave de cache durante o minuto.
  const minute = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
  // Enquanto a migration 0007 não rodou, a coluna scheduled_at não existe: cai para só publicadas.
  const filters = [`or=(published.eq.true,scheduled_at.lte.${minute})`, "published=eq.true"];

  for (const [index, filter] of filters.entries()) {
    const response = await fetch(`${url}/rest/v1/posts?select=*&${filter}&${extra}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      next: { tags: [POSTS_TAG], revalidate: 60 },
    });
    if (response.ok) return (await response.json()) as Post[];
    const body = await response.text();
    if (index === 0 && body.includes("scheduled_at")) continue;
    throw new Error(`Não foi possível ler as matérias (${response.status}).`);
  }
  return [];
}

export async function getPublishedPosts(): Promise<Post[]> {
  return fetchLivePosts("order=published_at.desc");
}

export async function getFeaturedPost(): Promise<Post | null> {
  const posts = await fetchLivePosts("featured=eq.true&order=published_at.desc&limit=1");
  return posts[0] ?? null;
}

export async function getPostBySlug(slug: string): Promise<Post | null> {
  const posts = await fetchLivePosts(`slug=eq.${encodeURIComponent(slug)}&limit=1`);
  return posts[0] ?? null;
}

// --- Admin (authenticated) queries ---

export async function getAllPostsAdmin(): Promise<Post[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function getPostByIdAdmin(id: string): Promise<Post | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// Colunas opcionais criadas por migrations posteriores (0005 tags, 0006
// show_category). Enquanto uma delas não existe no banco, salva sem ela em vez
// de falhar.
const OPTIONAL_COLUMNS = ["tags", "show_category", "scheduled_at"];

type DbError = { code?: string; message?: string } | null;

function missingOptionalColumn(error: DbError): string | null {
  if (!error || (error.code !== "PGRST204" && error.code !== "42703")) return null;
  return OPTIONAL_COLUMNS.find((column) => (error.message ?? "").includes(column)) ?? null;
}

async function saveWithoutMissingColumns(
  row: Record<string, unknown>,
  run: (row: Record<string, unknown>) => PromiseLike<{ error: DbError }>,
): Promise<DbError> {
  const current = { ...row };
  for (let attempt = 0; attempt <= OPTIONAL_COLUMNS.length; attempt++) {
    const { error } = await run(current);
    const missing = missingOptionalColumn(error);
    if (!missing || !(missing in current)) return error;
    delete current[missing];
  }
  return null;
}

export async function createPost(
  supabase: SupabaseClient,
  input: PostInput,
) {
  const row = {
    ...input,
    published_at: input.published ? new Date().toISOString() : (input.scheduled_at ?? null),
  };
  const error = await saveWithoutMissingColumns(row, (r) =>
    supabase.from("posts").insert(r),
  );
  if (error) throw error;
}

export async function updatePost(
  supabase: SupabaseClient,
  id: string,
  input: PostInput,
  wasPublished: boolean,
) {
  // Data de publicação: agora, ao publicar; o horário marcado, ao agendar; vazia, se o
  // agendamento for cancelado.
  let publishedAt: string | null | undefined;
  if (input.published && !wasPublished) publishedAt = new Date().toISOString();
  else if (!input.published && input.scheduled_at) publishedAt = input.scheduled_at;
  else if (!input.published && input.scheduled_at === null && !wasPublished) publishedAt = null;

  const row = {
    ...input,
    published_at: publishedAt,
    updated_at: new Date().toISOString(),
  };
  const error = await saveWithoutMissingColumns(row, (r) =>
    supabase.from("posts").update(r).eq("id", id),
  );
  if (error) throw error;
}

export async function deletePost(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.from("posts").delete().eq("id", id);
  if (error) throw error;
}
