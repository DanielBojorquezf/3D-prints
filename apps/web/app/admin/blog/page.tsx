import Link from "next/link";

import { CategoryForm } from "@/components/admin/blog/category-form";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, EmptyState, PageHeader } from "@/components/admin/ui/form-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/admin/ui/table";
import { catalogRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const day = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Mexico_City",
});

function oneCategory(value: { name: string } | { name: string }[] | null) {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function postBadge(post: { status: string; archived_at: string | null }) {
  if (post.archived_at) return { label: "Archivada", variant: "outline" } as const;
  if (post.status === "published") return { label: "Publicada", variant: "success" } as const;
  return { label: "Borrador", variant: "warning" } as const;
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function BlogAdminPage({ searchParams }: PageProps<"/admin/blog">) {
  await requireRole(catalogRoles);
  const { seccion } = await searchParams;
  const editingId = Array.isArray(seccion) ? seccion[0] : seccion;
  const supabase = await createClient();
  const [{ data: categories, error: categoryError }, { data: posts, error: postError }] =
    await Promise.all([
      supabase
        .from("blog_categories")
        .select("*")
        .order("sort", { ascending: false })
        .order("name"),
      supabase
        .from("blog_posts")
        .select("id, title, slug, status, published_at, archived_at, blog_categories ( name )")
        .order("updated_at", { ascending: false }),
    ]);
  if (categoryError) throw new Error(`No se pudieron leer las secciones: ${categoryError.message}`);
  if (postError) throw new Error(`No se pudieron leer las notas: ${postError.message}`);

  const editing = (categories ?? []).find((category) => category.id === editingId);

  return (
    <>
      <PageHeader
        title="Blog"
        description="Publica notas en la tienda. Impresiones y Datos ya están listas; puedes agregar más secciones."
        actions={
          <Button asChild>
            <Link href="/admin/blog/nuevo">Nueva nota</Link>
          </Button>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {(posts ?? []).length === 0 ? (
          <EmptyState
            title="Todavía no hay notas"
            description="Crea la primera. Elige Impresiones, Datos u otra sección, y publícala cuando esté lista."
            action={
              <Button asChild>
                <Link href="/admin/blog/nuevo">Nueva nota</Link>
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nota</TableHead>
                <TableHead>Sección</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(posts ?? []).map((post) => {
                const badge = postBadge(post);
                const category = oneCategory(post.blog_categories);
                return (
                  <TableRow key={post.id}>
                    <TableCell>
                      <Link href={`/admin/blog/${post.id}`} className="font-medium hover:underline">
                        {post.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        /blog/{post.slug}
                        {post.published_at ? ` · ${day.format(new Date(post.published_at))}` : ""}
                      </p>
                    </TableCell>
                    <TableCell>{category?.name ?? "Sin sección"}</TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{editing ? `Editar ${editing.name}` : "Nueva sección"}</CardTitle>
            {editing ? (
              <Link href="/admin/blog" className="text-sm underline">
                Crear otra
              </Link>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Agrupan las notas. Ocultar o archivar una sección la quita de la tienda junto con sus
            notas.
          </p>
          {(categories ?? []).length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {(categories ?? []).map((category) => (
                <li key={category.id} className="flex items-center justify-between gap-2">
                  <Link href={`/admin/blog?seccion=${category.id}`} className="hover:underline">
                    {category.name}
                  </Link>
                  <span className="flex gap-1">
                    {!category.is_visible ? <Badge variant="outline">Oculta</Badge> : null}
                    {category.archived_at ? <Badge variant="outline">Archivada</Badge> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <CategoryForm
            key={editing?.id ?? "nueva"}
            values={{
              id: editing?.id ?? "",
              name: editing?.name ?? "",
              slug: editing?.slug ?? "",
              description: editing?.description ?? "",
              sort: editing?.sort ?? 0,
              isVisible: editing?.is_visible ?? true,
              archived: Boolean(editing?.archived_at),
            }}
          />
        </Card>
      </div>
    </>
  );
}
