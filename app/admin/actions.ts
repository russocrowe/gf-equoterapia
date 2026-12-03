"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { assertAdmin } from "@/lib/auth";
import {
  createPost,
  deletePost,
  estimateReadMinutes,
  getPostByIdAdmin,
  POSTS_TAG,
  updatePost,
  type PostInput,
} from "@/lib/posts";
import { MAX_CONTENT_LENGTH, isContentKey } from "@/lib/content-defaults";
import {
  SITE_CONFIG_TAG,
  SITE_CONTENT_TAG,
  SITE_IMAGES_TAG,
} from "@/lib/public-data";
import { plainText, sanitizeRich } from "@/lib/rich-text";
import { centerInfoKeys } from "@/lib/site-config";
import { isSiteImageKey, siteImageMeta } from "@/lib/site-image-keys";
import { fromLocalInput } from "@/lib/schedule";
import { slugify } from "@/lib/slug";
import { parseTags } from "@/lib/tags";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok: boolean; message: string } | null;

// ---------------------------------------------------------------------------
// Matérias
// ---------------------------------------------------------------------------

type PostIntent = "save" | "publish" | "unpublish" | "schedule" | "unschedule";

const MAX_TITLE = 120;
const MAX_EXCERPT = 300;

function readPostInput(
  formData: FormData,
  intent: PostIntent,
  wasPublished: boolean,
): { input: PostInput } | { error: string } {
  const title = String(formData.get("title") ?? "").trim();
  const slug = slugify(String(formData.get("slug") ?? "") || title);
  const excerpt = String(formData.get("excerpt") ?? "").trim();
  const content = String(formData.get("content") ?? "");
  const category = String(formData.get("category") ?? "").trim();
  const cover = String(formData.get("cover_image") ?? "").trim();

  if (!title) return { error: "Escreva o título da matéria." };
  if (title.length > MAX_TITLE) {
    return { error: `O título passou de ${MAX_TITLE} caracteres. Encurte para o Google mostrar inteiro.` };
  }
  if (!slug) return { error: "O endereço da matéria (slug) ficou vazio." };
  if (!excerpt) return { error: "Escreva o resumo: ele aparece na lista de matérias e no Google." };
  if (excerpt.length > MAX_EXCERPT) {
    return { error: `O resumo passou de ${MAX_EXCERPT} caracteres.` };
  }
  if (!content.trim()) return { error: "O texto da matéria está vazio." };

  // A capa só pode vir do armazenamento do próprio site.
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (cover && !cover.startsWith(`${baseUrl}/storage/v1/object/public/`)) {
    return { error: "Endereço de capa não permitido. Envie a imagem pelo editor." };
  }

  const published =
    intent === "publish" ? true : intent === "unpublish" ? false : wasPublished;

  // Agendamento: "schedule" marca o horário; publicar, voltar a rascunho e cancelar o limpam;
  // "save" não mexe (a matéria agendada continua agendada).
  let scheduledAt: string | null | undefined;
  if (intent === "schedule") {
    const when = fromLocalInput(String(formData.get("scheduled_at") ?? ""));
    if (!when) return { error: "Escolha o dia e a hora em que a matéria deve aparecer no site." };
    if (new Date(when).getTime() < Date.now() + 60 * 1000) {
      return { error: "Esse horário já passou. Escolha uma data futura ou use \"Publicar agora\"." };
    }
    scheduledAt = when;
  } else if (intent === "publish" || intent === "unpublish" || intent === "unschedule") {
    scheduledAt = null;
  }

  return {
    input: {
      slug,
      title,
      excerpt,
      content,
      category,
      read_minutes: estimateReadMinutes(content),
      cover_image: cover || null,
      featured: formData.get("featured") === "on",
      published,
      scheduled_at: scheduledAt,
      author_name: String(formData.get("author_name") ?? "").trim() || null,
      author_role: String(formData.get("author_role") ?? "").trim() || null,
      reviewed_by: String(formData.get("reviewed_by") ?? "").trim() || null,
      reviewed_role: String(formData.get("reviewed_role") ?? "").trim() || null,
      tags: parseTags(String(formData.get("tags") ?? "")),
      show_category: formData.get("show_category") === "on",
    },
  };
}

function revalidatePosts(...slugs: (string | undefined)[]) {
  updateTag(POSTS_TAG);
  revalidatePath("/admin", "layout");
  revalidatePath("/equoterapia");
  revalidatePath("/");
  for (const slug of slugs) if (slug) revalidatePath(`/blog/${slug}`);
}

async function savePost(id: string | null, formData: FormData): Promise<FormState> {
  await assertAdmin();

  const rawIntent = String(formData.get("intent") ?? "save");
  const intent: PostIntent =
    rawIntent === "publish" ||
    rawIntent === "unpublish" ||
    rawIntent === "schedule" ||
    rawIntent === "unschedule"
      ? rawIntent
      : "save";

  const existing = id ? await getPostByIdAdmin(id) : null;
  if (id && !existing) return { ok: false, message: "Essa matéria não existe mais." };

  const parsed = readPostInput(formData, intent, existing?.published ?? false);
  if ("error" in parsed) return { ok: false, message: parsed.error };

  const supabase = await createClient();

  // Sem a migration 0007 o banco não guarda o horário: avisa em vez de salvar sem agendar.
  if (intent === "schedule") {
    const { error: probe } = await supabase.from("posts").select("scheduled_at").limit(1);
    if (probe && (probe.message ?? "").includes("scheduled_at")) {
      return {
        ok: false,
        message:
          "O agendamento ainda não foi ativado no banco de dados. Rode o SQL da migration 0007 no Supabase e tente de novo.",
      };
    }
  }

  try {
    if (id) await updatePost(supabase, id, parsed.input, existing?.published ?? false);
    else await createPost(supabase, parsed.input);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return {
        ok: false,
        message: "Esse endereço (slug) já está em uso por outra matéria. Escolha outro.",
      };
    }
    return {
      ok: false,
      message: "Não foi possível salvar agora. Seu texto continua na tela; tente de novo em instantes.",
    };
  }

  revalidatePosts(parsed.input.slug, existing?.slug);
  const notice =
    intent === "publish"
      ? "publicada"
      : intent === "unpublish" || intent === "unschedule"
        ? "rascunho"
        : intent === "schedule"
          ? "agendada"
          : "salva";
  redirect(`/admin/materias?aviso=${notice}`);
}

export async function createPostAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return savePost(null, formData);
}

export async function updatePostAction(
  id: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return savePost(id, formData);
}

export async function deletePostAction(id: string) {
  await assertAdmin();
  const supabase = await createClient();
  await deletePost(supabase, id);
  revalidatePosts();
}

// ---------------------------------------------------------------------------
// Informações do centro
// ---------------------------------------------------------------------------

export async function saveCenterInfoAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await assertAdmin();

  const value: Record<string, string> = {};
  for (const key of centerInfoKeys) {
    value[key] = String(formData.get(key) ?? "")
      .trim()
      .slice(0, 300);
  }

  if (
    value.email &&
    !value.email.startsWith("[") &&
    !/^\S+@\S+\.\S+$/.test(value.email)
  ) {
    return { ok: false, message: "O e-mail informado não parece válido." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key: "center", value }, { onConflict: "key" });

  if (error) {
    return {
      ok: false,
      message: "Não foi possível salvar agora. Tente novamente em instantes.",
    };
  }

  updateTag(SITE_CONFIG_TAG);
  revalidatePath("/", "layout");
  return { ok: true, message: "Informações salvas. O site já mostra os novos dados." };
}

// ---------------------------------------------------------------------------
// Imagens do site
// ---------------------------------------------------------------------------

export async function saveSiteImageAction(input: {
  key: string;
  url: string;
  alt: string;
  caption: string;
}): Promise<FormState> {
  await assertAdmin();

  if (!isSiteImageKey(input.key)) {
    return { ok: false, message: "Imagem desconhecida." };
  }

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const allowedPrefix = `${baseUrl}/storage/v1/object/public/site-images/`;
  if (input.url && !input.url.startsWith(allowedPrefix)) {
    return { ok: false, message: "Endereço de imagem não permitido." };
  }

  const supabase = await createClient();
  const values = {
    url: input.url,
    alt: input.alt.trim().slice(0, 300),
    caption: input.caption.trim().slice(0, 120),
  };
  const updated = await supabase
    .from("site_images")
    .update(values)
    .eq("key", input.key)
    .select("key");
  let error = updated.error;

  // Foto nova (ainda sem linha no banco): cria a linha na primeira gravação.
  if (!error && updated.data?.length === 0) {
    const meta = siteImageMeta[input.key];
    ({ error } = await supabase.from("site_images").insert({
      key: input.key,
      label: meta.label,
      description: meta.description,
      ...values,
    }));
  }

  if (error) {
    return { ok: false, message: "Não foi possível salvar a imagem agora." };
  }

  updateTag(SITE_IMAGES_TAG);
  revalidatePath("/", "layout");
  return { ok: true, message: "Imagem salva e publicada." };
}

// ---------------------------------------------------------------------------
// Textos das páginas (editor visual / "canvas")
// ---------------------------------------------------------------------------

export type SaveContentResult = {
  ok: boolean;
  message: string;
  // Valor final de cada chave, já limpo; "" = voltou ao texto original.
  saved?: Record<string, string>;
};

export async function saveContentAction(
  changes: Record<string, string>,
): Promise<SaveContentResult> {
  await assertAdmin();

  const clean: Record<string, string> = {};
  for (const [key, raw] of Object.entries(changes ?? {})) {
    if (!isContentKey(key) || typeof raw !== "string") continue;
    const value = sanitizeRich(raw);
    if (plainText(value).length > MAX_CONTENT_LENGTH) {
      return {
        ok: false,
        message: `Um dos textos passou de ${MAX_CONTENT_LENGTH} caracteres. Encurte e salve de novo.`,
      };
    }
    clean[key] = plainText(value) ? value : "";
  }

  if (Object.keys(clean).length === 0) {
    return { ok: true, message: "Nada para salvar.", saved: {} };
  }

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "content")
    .maybeSingle();

  if (readError) {
    return { ok: false, message: "Não foi possível ler os textos atuais. Tente de novo." };
  }

  const merged: Record<string, string> = {
    ...((existing?.value as Record<string, string> | null) ?? {}),
  };
  for (const [key, value] of Object.entries(clean)) {
    if (value) merged[key] = value;
    else delete merged[key]; // texto vazio = volta ao padrão do site
  }

  const { error } = await supabase
    .from("site_settings")
    .upsert({ key: "content", value: merged }, { onConflict: "key" });

  if (error) {
    return {
      ok: false,
      message: "Não foi possível salvar agora. Suas alterações continuam na tela.",
    };
  }

  updateTag(SITE_CONTENT_TAG);
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: "Alterações publicadas. O site já mostra os novos textos.",
    saved: clean,
  };
}
