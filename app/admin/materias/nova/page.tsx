import Link from "next/link";
import PostForm from "@/components/admin/PostForm";
import { createPostAction } from "@/app/admin/actions";
import { requireAdminPage } from "@/lib/auth";
import { buildSuggestions } from "@/lib/post-suggestions";
import { getAllPostsAdmin } from "@/lib/posts";
import { nextQueueSlot } from "@/lib/schedule";

export default async function NewPostPage() {
  await requireAdminPage("/admin/materias/nova");
  const all = await getAllPostsAdmin();
  const suggestions = buildSuggestions(all);
  const nextSlot = nextQueueSlot(all.map((post) => post.scheduled_at));

  return (
    <div>
      <Link href="/admin/materias" className="link-arrow">
        ← Voltar às matérias
      </Link>
      <h1 className="my-6 text-[clamp(2rem,1.4rem+2vw,2.8rem)]">
        Nova <em>matéria</em>
      </h1>
      <PostForm action={createPostAction} suggestions={suggestions} nextSlot={nextSlot} />
    </div>
  );
}
