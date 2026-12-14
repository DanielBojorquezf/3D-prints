"use server";

import { blogCategorySchema, blogPostSchema } from "@impresiones/shared";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { catalogRoles, requireRole } from "@/lib/auth";
import { BLOG_TAG } from "@/lib/store/blog";
import { createClient } from "@/lib/supabase/server";

export type BlogState = { ok: boolean; message: string };

const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];

function refreshBlog(slug?: string, previousSlug?: string) {
  updateTag(BLOG_TAG);
  revalidatePath("/blog");
  revalidatePath("/admin/blog");
  revalidatePath("/", "layout");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/blog/${slug}`);
  if (previousSlug && previousSlug !== slug) revalidatePath(`/blog/${previousSlug}`);
}

function duplicate(error: { code?: string; message: string }, what: string) {
  if (error.code === "23505") return `Ese slug ya lo usa otra ${what}.`;
  return `No se guardó la ${what}: ${error.message}`;
}

async function uploadCover(
  supabase: Awaited<ReturnType<typeof createClient>>,
  file: FormDataEntryValue | null,
): Promise<{ path?: string; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return {};
  if (!imageTypes.includes(file.type))
    return { error: "Sube la portada en JPG, PNG, WEBP o AVIF." };
  if (file.size > 5 * 1024 * 1024)
    return { error: "La portada pesa más de 5 MB. Redúcela antes de subirla." };
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = `blog/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from("store-media")
    .upload(path, file, { contentType: file.type });
  return error ? { error: `No se subió la portada: ${error.message}` } : { path };
}

export async function saveCategory(_prev: BlogState, formData: FormData): Promise<BlogState> {
  await requireRole(catalogRoles);
  const parsed = blogCategorySchema.safeParse({
    id: formData.get("id") ?? "",
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description") ?? "",
    sort: formData.get("sort") ?? 0,
    isVisible: formData.get("isVisible") === "on",
    archive: formData.get("archive") === "on",
  });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const value = parsed.data;
  const supabase = await createClient();

  let archivedAt: string | null = null;
  if (value.archive) {
    if (value.id) {
      const { data: current } = await supabase
        .from("blog_categories")
        .select("archived_at")
        .eq("id", value.id)
        .maybeSingle();
      archivedAt = current?.archived_at ?? new Date().toISOString();
    } else {
      archivedAt = new Date().toISOString();
    }
  }

  const row = {
    name: value.name,
    slug: value.slug,
    description: value.description,
    sort: value.sort,
    is_visible: value.isVisible,
    archived_at: archivedAt,
  };
  const { data, error } = value.id
    ? await supabase.from("blog_categories").update(row).eq("id", value.id).select("id").single()
    : await supabase.from("blog_categories").insert(row).select("id").single();
  if (error || !data)
    return { ok: false, message: duplicate(error ?? { message: "sin respuesta" }, "sección") };

  refreshBlog();
  if (!value.id) redirect(`/admin/blog?seccion=${data.id}`);
  return { ok: true, message: "Sección guardada." };
}

export async function savePost(_prev: BlogState, formData: FormData): Promise<BlogState> {
  const user = await requireRole(catalogRoles);
  const parsed = blogPostSchema.safeParse({
    id: formData.get("id") ?? "",
    categoryId: formData.get("categoryId"),
    title: formData.get("title"),
    slug: formData.get("slug"),
    excerpt: formData.get("excerpt") ?? "",
    body: formData.get("body") ?? "",
    status: formData.get("status"),
    archive: formData.get("archive") === "on",
  });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const value = parsed.data;
  const supabase = await createClient();

  const { data: category, error: categoryError } = await supabase
    .from("blog_categories")
    .select("id, is_visible, archived_at")
    .eq("id", value.categoryId)
    .maybeSingle();
  if (categoryError)
    return { ok: false, message: `No se pudo leer la sección: ${categoryError.message}` };
  if (!category || category.archived_at)
    return { ok: false, message: "Elige una sección que siga activa." };

  const cover = await uploadCover(supabase, formData.get("cover"));
  if (cover.error) return { ok: false, message: cover.error };

  let publishedAt: string | null = value.status === "published" ? new Date().toISOString() : null;
  let archivedAt: string | null = value.archive ? new Date().toISOString() : null;
  let previousSlug: string | undefined;
  if (value.id) {
    const { data: current, error: currentError } = await supabase
      .from("blog_posts")
      .select("slug, published_at, archived_at")
      .eq("id", value.id)
      .maybeSingle();
    if (currentError)
      return { ok: false, message: `No se pudo leer la nota: ${currentError.message}` };
    if (!current) return { ok: false, message: "Esa nota ya no está. Recarga la página." };
    previousSlug = current.slug;
    if (value.status === "published") publishedAt = current.published_at ?? publishedAt;
    if (value.archive) archivedAt = current.archived_at ?? archivedAt;
  }

  const row = {
    category_id: value.categoryId,
    title: value.title,
    slug: value.slug,
    excerpt: value.excerpt,
    body: value.body,
    status: value.status,
    published_at: publishedAt,
    archived_at: archivedAt,
    ...(cover.path
      ? { cover_path: cover.path }
      : formData.get("removeCover") === "on"
        ? { cover_path: null }
        : {}),
  };
  const { data, error } = value.id
    ? await supabase.from("blog_posts").update(row).eq("id", value.id).select("id").single()
    : await supabase
        .from("blog_posts")
        .insert({ ...row, author_id: user.id })
        .select("id")
        .single();
  if (error || !data)
    return { ok: false, message: duplicate(error ?? { message: "sin respuesta" }, "nota") };

  refreshBlog(value.slug, previousSlug);
  if (!value.id) redirect(`/admin/blog/${data.id}`);
  if (value.status === "published" && !category.is_visible) {
    return {
      ok: true,
      message: "Nota guardada. La sección está oculta, así que la nota no aparece en la tienda.",
    };
  }
  return { ok: true, message: "Nota guardada." };
}
