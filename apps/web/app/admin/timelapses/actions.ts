"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { requireRole, staffRoleList } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/store/data";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_BYTES = 50 * 1024 * 1024;
const videoTypes: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export type TimelapseUpload =
  { ok: true; path: string; token: string } | { ok: false; message: string };
export type TimelapseState = { ok: boolean; message: string };

const startSchema = z.object({
  productId: z.string().uuid("Elige un producto."),
  type: z.string(),
  size: z.number().int().positive(),
});

/** Devuelve una URL firmada de subida (2 h) bajo store-media/timelapses/<producto>/. El navegador sube directo. */
export async function startTimelapseUpload(
  input: z.infer<typeof startSchema>,
): Promise<TimelapseUpload> {
  await requireRole(staffRoleList);
  const parsed = startSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const extension = videoTypes[parsed.data.type];
  if (!extension)
    return {
      ok: false,
      message: "Sube un video MP4, WEBM o MOV. Bambu Studio exporta el time-lapse en MP4.",
    };
  if (parsed.data.size > MAX_BYTES) {
    return { ok: false, message: "El video pesa más de 50 MB. Recórtalo o expórtalo en 720p." };
  }

  const path = `timelapses/${parsed.data.productId}/${crypto.randomUUID()}.${extension}`;
  const { data, error } = await createAdminClient()
    .storage.from("store-media")
    .createSignedUploadUrl(path);
  if (error || !data)
    return {
      ok: false,
      message: `No se pudo preparar la subida: ${error?.message ?? "sin respuesta"}`,
    };
  return { ok: true, path: data.path, token: data.token };
}

const saveSchema = z.object({
  productId: z.string().uuid(),
  path: z.string().regex(/^timelapses\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(mp4|webm|mov)$/),
  alt: z
    .string()
    .trim()
    .min(3, "Describe el video, por ejemplo: Llavero con nombre imprimiéndose capa por capa.")
    .max(200),
  orderId: z.string().uuid().nullable(),
  printJobId: z.string().uuid().nullable(),
});

export async function saveTimelapse(
  _prev: TimelapseState,
  formData: FormData,
): Promise<TimelapseState> {
  await requireRole(staffRoleList);
  const optional = (key: string) => {
    const value = String(formData.get(key) ?? "").trim();
    return value === "" ? null : value;
  };
  const parsed = saveSchema.safeParse({
    productId: formData.get("productId"),
    path: formData.get("path"),
    alt: formData.get("alt"),
    orderId: optional("orderId"),
    printJobId: optional("printJobId"),
  });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  if (!parsed.data.path.startsWith(`timelapses/${parsed.data.productId}/`)) {
    return { ok: false, message: "El video no corresponde a ese producto. Súbelo de nuevo." };
  }

  const extension = parsed.data.path.split(".").pop() ?? "mp4";
  const mime = Object.entries(videoTypes).find(([, ext]) => ext === extension)?.[0] ?? "video/mp4";
  const { error } = await createAdminClient().from("product_images").insert({
    product_id: parsed.data.productId,
    storage_path: parsed.data.path,
    alt: parsed.data.alt,
    kind: "timelapse",
    mime_type: mime,
    order_id: parsed.data.orderId,
    print_job_id: parsed.data.printJobId,
    sort: 1000,
  });
  if (error)
    return {
      ok: false,
      message: `El video se subió pero no se ligó al producto: ${error.message}`,
    };

  updateTag(CATALOG_TAG);
  revalidatePath("/admin/timelapses");
  return {
    ok: true,
    message: "Time-lapse guardado. Ya aparece en la página del producto si está publicado.",
  };
}

export async function deleteTimelapse(formData: FormData) {
  await requireRole(["owner", "admin", "ventas", "lab"]);
  const id = z.string().uuid().parse(formData.get("id"));
  const admin = createAdminClient();
  const { data } = await admin
    .from("product_images")
    .select("storage_path")
    .eq("id", id)
    .eq("kind", "timelapse")
    .maybeSingle();
  if (!data) return;
  await admin.storage.from("store-media").remove([data.storage_path]);
  await admin.from("product_images").delete().eq("id", id);
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/timelapses");
}
