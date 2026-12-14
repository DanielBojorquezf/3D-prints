import Link from "next/link";

import { PostForm } from "@/components/admin/blog/post-form";
import { Button } from "@/components/admin/ui/button";
import { Card, PageHeader } from "@/components/admin/ui/form-controls";
import { catalogRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function NewPostPage() {
  await requireRole(catalogRoles);
  const supabase = await createClient();
  const { data: categories, error } = await supabase
    .from("blog_categories")
    .select("id, name, archived_at")
    .order("sort", { ascending: false })
    .order("name");
  if (error) throw new Error(`No se pudieron leer las secciones: ${error.message}`);

  return (
    <>
      <PageHeader
        title="Nueva nota"
        description="Se ve en la tienda cuando el estado es Publicada y la sección está visible."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/blog">Volver al blog</Link>
          </Button>
        }
      />
      <Card className="max-w-3xl">
        <PostForm
          values={{
            id: "",
            title: "",
            slug: "",
            excerpt: "",
            body: "",
            categoryId: "",
            status: "draft",
            archived: false,
            coverUrl: "",
            categories: (categories ?? []).map((category) => ({
              id: category.id,
              name: category.name,
              archived: Boolean(category.archived_at),
            })),
          }}
        />
      </Card>
    </>
  );
}
