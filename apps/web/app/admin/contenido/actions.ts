"use server";

import { contentSchemas, type ContentSection } from "@impresiones/shared";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { catalogRoles, requireRole } from "@/lib/auth";
import { CONTENT_TAG } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";

export type ContentState = { ok: boolean; message: string };

const sectionSchema = z.enum(Object.keys(contentSchemas) as [ContentSection, ...ContentSection[]]);

export async function saveContent(_prev: ContentState, formData: FormData): Promise<ContentState> {
  const user = await requireRole(catalogRoles);
  const section = sectionSchema.safeParse(formData.get("section"));
  if (!section.success) return { ok: false, message: "Sección desconocida." };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { ok: false, message: "El formulario llegó incompleto. Recarga la página." };
  }
  const parsed = contentSchemas[section.data].safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, message: `${issue?.path.join(" › ") || "Contenido"}: ${issue?.message ?? "revisa los datos."}` };
  }

  const publish = formData.get("intent") === "publish";
  const supabase = await createClient();
  const { error } = await supabase
    .from("site_content")
    .update({
      draft: parsed.data,
      ...(publish ? { published: parsed.data, published_at: new Date().toISOString() } : {}),
      updated_by: user.id,
    })
    .eq("section", section.data);
  if (error) return { ok: false, message: `No se guardó: ${error.message}` };

  revalidatePath("/admin/contenido");
  if (publish) {
    updateTag(CONTENT_TAG);
    return { ok: true, message: "Sección publicada. La tienda ya muestra el cambio." };
  }
  return { ok: true, message: "Borrador guardado. Publica para mostrarlo en la tienda." };
}

export async function setSectionVisibility(section: string, visible: boolean): Promise<ContentState> {
  await requireRole(catalogRoles);
  const parsed = sectionSchema.safeParse(section);
  if (!parsed.success) return { ok: false, message: "Sección desconocida." };
  const supabase = await createClient();
  const { error } = await supabase.from("site_content").update({ is_visible: visible }).eq("section", parsed.data);
  if (error) return { ok: false, message: error.message };
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenido");
  return { ok: true, message: visible ? "Sección visible." : "Sección oculta." };
}

export async function moveSection(section: string, direction: "up" | "down"): Promise<ContentState> {
  await requireRole(catalogRoles);
  const supabase = await createClient();
  const { data: rows, error } = await supabase.from("site_content").select("section, sort").order("sort");
  if (error || !rows) return { ok: false, message: error?.message ?? "No se pudo leer el orden." };

  const index = rows.findIndex((row) => row.section === section);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= rows.length) return { ok: true, message: "" };

  const order = rows.map((row) => row.section);
  [order[index], order[target]] = [order[target], order[index]];
  for (const [position, name] of order.entries()) {
    const { error: updateError } = await supabase
      .from("site_content")
      .update({ sort: (position + 1) * 10 })
      .eq("section", name);
    if (updateError) return { ok: false, message: updateError.message };
  }
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenido");
  return { ok: true, message: "Orden guardado." };
}
