"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { catalogRoles, requireRole } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";

export type CollectionState = { ok: boolean; message: string };

/** Fechas del formulario en hora del centro de México (UTC-6, sin horario de verano desde 2022). */
function toUtc(date: string) {
  return date ? new Date(`${date}T00:00:00-06:00`).toISOString() : null;
}

const collectionSchema = z
  .object({
    id: z.union([z.literal(""), z.string().uuid()]),
    name: z.string().trim().min(2, "Escribe el nombre de la temporada.").max(80),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "El slug usa minúsculas, números y guiones. Ejemplo: dia-de-muertos."),
    description: z.string().trim().max(300),
    startsAt: z.string(),
    endsAt: z.string(),
    priority: z.coerce.number().int().min(0).max(100),
    isVisible: z.boolean(),
  })
  .refine((value) => !value.startsAt || !value.endsAt || value.endsAt > value.startsAt, {
    message: "La fecha de fin debe ser posterior a la de inicio.",
  });

const heroImageTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];

async function uploadHeroImage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  file: FormDataEntryValue | null,
): Promise<{ path?: string; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return {};
  if (!heroImageTypes.includes(file.type)) return { error: "Sube la imagen de portada en JPG, PNG, WEBP o AVIF." };
  if (file.size > 5 * 1024 * 1024) return { error: "La imagen de portada pesa más de 5 MB. Redúcela antes de subirla." };
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = `temporadas/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("store-media").upload(path, file, { contentType: file.type });
  return error ? { error: `No se subió la imagen de portada: ${error.message}` } : { path };
}

export async function saveCollection(_prev: CollectionState, formData: FormData): Promise<CollectionState> {
  await requireRole(catalogRoles);
  const parsed = collectionSchema.safeParse({
    id: formData.get("id") ?? "",
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description") ?? "",
    startsAt: formData.get("startsAt") ?? "",
    endsAt: formData.get("endsAt") ?? "",
    priority: formData.get("priority") ?? 0,
    isVisible: formData.get("isVisible") === "on",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const value = parsed.data;

  const supabase = await createClient();
  const heroImage = await uploadHeroImage(supabase, formData.get("heroImage"));
  if (heroImage.error) return { ok: false, message: heroImage.error };

  const row = {
    name: value.name,
    slug: value.slug,
    description: value.description,
    starts_at: toUtc(value.startsAt),
    ends_at: toUtc(value.endsAt),
    priority: value.priority,
    is_visible: value.isVisible,
    ...(heroImage.path ? { hero_image: heroImage.path } : formData.get("removeHeroImage") === "on" ? { hero_image: null } : {}),
  };
  const { error } = value.id
    ? await supabase.from("collections").update(row).eq("id", value.id)
    : await supabase.from("collections").insert(row);
  if (error) {
    return {
      ok: false,
      message: error.code === "23505" ? "Ese slug ya lo usa otra temporada." : `No se guardó la temporada: ${error.message}`,
    };
  }

  updateTag(CATALOG_TAG);
  revalidatePath("/admin/colecciones");
  if (!value.id) redirect("/admin/colecciones");
  return { ok: true, message: "Temporada guardada." };
}
