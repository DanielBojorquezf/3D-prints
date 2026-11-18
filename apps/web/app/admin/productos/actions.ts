"use server";

import { productInputSchema } from "@impresiones/shared";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { catalogRoles, requireRole } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";

export type ProductFormState = { ok: boolean; message: string; fieldErrors?: Record<string, string> };

/** Traduce errores de Postgres a mensajes que dicen qué hacer. Los del bloqueo de licencias ya vienen en español. */
function dbMessage(error: { code?: string; message: string; details?: string | null }) {
  if (error.code === "23505") {
    if (error.message.includes("sku")) return "Ese SKU ya lo usa otra variante. Cambia el SKU para que sea único.";
    if (error.message.includes("slug")) return "Ese slug ya lo usa otro producto. Cambia el slug.";
    return "Ya existe un registro con esos datos únicos.";
  }
  if (error.code === "42501") return "Tu rol no puede editar el catálogo. Pide a un admin que lo haga.";
  return error.message;
}

function refreshCatalog(productId?: string) {
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/productos");
  if (productId) revalidatePath(`/admin/productos/${productId}`);
}

export async function saveProduct(_prev: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireRole(catalogRoles);

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { ok: false, message: "El formulario llegó incompleto. Recarga la página e intenta de nuevo." };
  }
  const id = z.string().uuid().optional().safeParse(formData.get("id") || undefined);
  const parsed = productInputSchema.safeParse(raw);
  if (!parsed.success || !id.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error?.issues ?? []) fieldErrors[issue.path.join(".")] ??= issue.message;
    return { ok: false, message: Object.values(fieldErrors)[0] ?? "Revisa los campos marcados.", fieldErrors };
  }
  const input = parsed.data;
  const supabase = await createClient();

  const row = {
    name: input.name,
    slug: input.slug,
    description_md: input.descriptionMd,
    category_id: input.categoryId,
    is_featured: input.isFeatured,
    featured_sort: input.featuredSort,
    fulfillment: input.fulfillment,
    lead_time_days: input.leadTimeDays,
    materials: input.materials,
    care: input.care,
    seo_title: input.seoTitle || null,
    seo_description: input.seoDescription || null,
  };

  // Primero se guarda como estaba publicado; el estado final se aplica al final, cuando las variantes ya existen.
  let productId = id.data;
  if (productId) {
    const { error } = await supabase.from("products").update(row).eq("id", productId);
    if (error) return { ok: false, message: dbMessage(error) };
  } else {
    const { data, error } = await supabase
      .from("products")
      .insert({ ...row, status: "draft", is_visible_in_store: false })
      .select("id")
      .single();
    if (error) return { ok: false, message: dbMessage(error) };
    productId = data.id;
  }

  const { data: existing, error: existingError } = await supabase
    .from("variants")
    .select("id")
    .eq("product_id", productId);
  if (existingError) return { ok: false, message: dbMessage(existingError) };

  const keptIds = new Set(input.variants.flatMap((variant) => (variant.id ? [variant.id] : [])));
  const removed = (existing ?? []).filter((variant) => !keptIds.has(variant.id)).map((variant) => variant.id);
  if (removed.length > 0) {
    // Las variantes pueden estar en pedidos: se desactivan, no se borran.
    const { error } = await supabase.from("variants").update({ is_active: false }).in("id", removed);
    if (error) return { ok: false, message: dbMessage(error) };
  }

  for (const [index, variant] of input.variants.entries()) {
    const values = {
      sku: variant.sku,
      name: variant.name,
      price_cents: variant.price,
      customizable: variant.customizable,
      is_active: variant.isActive,
      sort: index + 1,
    };
    const { error } = variant.id
      ? await supabase.from("variants").update(values).eq("id", variant.id).eq("product_id", productId)
      : await supabase.from("variants").insert({ ...values, product_id: productId });
    if (error) return { ok: false, message: dbMessage(error) };
  }

  const { error: imageDeleteError } = await supabase.from("product_images").delete().eq("product_id", productId);
  if (imageDeleteError) return { ok: false, message: dbMessage(imageDeleteError) };
  if (input.images.length > 0) {
    const { error } = await supabase.from("product_images").insert(
      input.images.map((image, index) => ({
        product_id: productId,
        storage_path: image.path,
        alt: image.alt,
        sort: index,
        kind: image.path.startsWith("/catalogo/") ? ("render" as const) : ("photo" as const),
      })),
    );
    if (error) return { ok: false, message: dbMessage(error) };
  }

  const { error: unlinkError } = await supabase.from("product_collections").delete().eq("product_id", productId);
  if (unlinkError) return { ok: false, message: dbMessage(unlinkError) };
  if (input.collectionIds.length > 0) {
    const { error } = await supabase
      .from("product_collections")
      .insert(input.collectionIds.map((collectionId) => ({ product_id: productId, collection_id: collectionId })));
    if (error) return { ok: false, message: dbMessage(error) };
  }

  const isActive = input.status === "active";
  if (isActive && !input.variants.some((variant) => variant.isActive)) {
    return { ok: false, message: "Para publicar, deja al menos una variante activa." };
  }
  const { error: statusError } = await supabase
    .from("products")
    .update({
      status: input.status,
      is_visible_in_store: input.isVisibleInStore,
      archived_at: input.status === "archived" ? new Date().toISOString() : null,
    })
    .eq("id", productId);

  refreshCatalog(productId);

  if (statusError) {
    return {
      ok: false,
      message: `Cambios guardados, pero el producto sigue sin publicarse. ${dbMessage(statusError)}`,
    };
  }

  if (!id.data) redirect(`/admin/productos/${productId}?guardado=1`);
  return { ok: true, message: isActive && input.isVisibleInStore ? "Producto guardado y publicado." : "Producto guardado." };
}

const flagSchema = z.object({
  id: z.string().uuid(),
  field: z.enum(["is_visible_in_store", "is_featured"]),
  value: z.boolean(),
});

export async function setProductFlag(input: z.input<typeof flagSchema>): Promise<{ ok: boolean; message: string }> {
  await requireRole(catalogRoles);
  const parsed = flagSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Petición inválida." };
  const { id, field, value } = parsed.data;

  const supabase = await createClient();
  const patch =
    field === "is_visible_in_store"
      ? value
        ? { is_visible_in_store: true, status: "active" as const, archived_at: null }
        : { is_visible_in_store: false }
      : { is_featured: value };
  const { error } = await supabase.from("products").update(patch).eq("id", id);
  if (error) return { ok: false, message: dbMessage(error) };

  refreshCatalog(id);
  return { ok: true, message: "" };
}

const featuredOrderSchema = z.array(z.string().uuid()).min(1).max(100);

export async function reorderFeatured(ids: string[]): Promise<{ ok: boolean; message: string }> {
  await requireRole(catalogRoles);
  const parsed = featuredOrderSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, message: "Petición inválida." };

  const supabase = await createClient();
  const results = await Promise.all(
    parsed.data.map((id, index) =>
      supabase.from("products").update({ featured_sort: (index + 1) * 10 }).eq("id", id).eq("is_featured", true),
    ),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error) return { ok: false, message: dbMessage(failed.error) };

  refreshCatalog();
  return { ok: true, message: "Orden guardado." };
}

const allowedImageTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export async function uploadProductImage(formData: FormData): Promise<{ ok: boolean; message: string; path?: string }> {
  await requireRole(catalogRoles);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Elige una foto." };
  if (!allowedImageTypes.includes(file.type)) {
    return { ok: false, message: "Sube la foto en JPG, PNG, WEBP o AVIF." };
  }
  if (file.size > 5 * 1024 * 1024) return { ok: false, message: "La foto pesa más de 5 MB. Redúcela antes de subirla." };

  const extension = file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
  const path = `productos/${crypto.randomUUID()}.${extension}`;
  const supabase = await createClient();
  const { error } = await supabase.storage.from("store-media").upload(path, file, { contentType: file.type });
  if (error) return { ok: false, message: `No se subió la foto: ${error.message}` };
  return { ok: true, message: "Foto subida.", path };
}
