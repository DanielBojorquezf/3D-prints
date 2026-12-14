import Link from "next/link";
import { notFound } from "next/navigation";

import { PostForm } from "@/components/admin/blog/post-form";
import { Button } from "@/components/admin/ui/button";
import { Card, PageHeader } from "@/components/admin/ui/form-controls";
import { catalogRoles, requireRole } from "@/lib/auth";
import { imageUrl } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function EditPostPage({ params }: PageProps<"/admin/blog/[id]">) {
  await requireRole(catalogRoles);
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: post, error }, { data: categories, error: categoryError }] = await Promise.all([
    supabase.from("blog_posts").select("*").eq("id", id).maybeSingle(),
    supabase.from("blog_categories").select("id, name, archived_at, is_visible").order("name"),
  ]);
  if (error) throw new Error(`No se pudo leer la nota: ${error.message}`);
  if (categoryError) throw new Error(`No se pudieron leer las secciones: ${categoryError.message}`);
  if (!post) notFound();

  const category = (categories ?? []).find((item) => item.id === post.category_id);
  const onStore =
    post.status === "published" &&
    !post.archived_at &&
    category?.is_visible &&
    !category.archived_at;

  return (
    <>
      <PageHeader
        title="Editar nota"
        description="Se ve en la tienda cuando el estado es Publicada y la sección está visible."
        actions={
          <>
            {onStore ? (
              <Button variant="outline" asChild>
                <Link href={`/blog/${post.slug}`}>Ver en la tienda</Link>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href="/admin/blog">Volver al blog</Link>
            </Button>
          </>
        }
      />
      {post.archived_at ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Esta nota está archivada y no se ve en la tienda.
        </p>
      ) : null}
      {post.status === "published" && category && !category.is_visible && !post.archived_at ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Esta nota está publicada, pero su sección está oculta. No se ve en la tienda.
        </p>
      ) : null}
      <Card className="max-w-3xl">
        <PostForm
          key={post.id}
          values={{
            id: post.id,
            title: post.title,
            slug: post.slug,
            excerpt: post.excerpt,
            body: post.body,
            categoryId: post.category_id,
            status: post.status === "published" ? "published" : "draft",
            archived: Boolean(post.archived_at),
            coverUrl: post.cover_path ? imageUrl(post.cover_path) : "",
            categories: (categories ?? []).map((item) => ({
              id: item.id,
              name: item.name,
              archived: Boolean(item.archived_at),
            })),
          }}
        />
      </Card>
    </>
  );
}
