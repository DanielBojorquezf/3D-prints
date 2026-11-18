"use server";

import { formatPesos, leadSchema, parsePricingSettings } from "@impresiones/shared";

import { loadCalibration, quoteStl } from "@/lib/lab/quote";
import { clientIp, firstExhausted, rateLimitMessage } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";

export type LeadState = { ok: boolean; message: string; fieldErrors?: Record<string, string> };

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const allowedExtensions = ["stl", "3mf", "step", "stp", "obj", "jpg", "jpeg", "png", "webp", "heic"];

export async function submitLead(_prev: LeadState, formData: FormData): Promise<LeadState> {
  if (String(formData.get("sitio") ?? "") !== "") {
    return { ok: true, message: "Recibimos tu solicitud. Te escribimos en menos de un día hábil." };
  }

  const parsed = leadSchema.safeParse({
    contact: formData.get("contacto"),
    description: formData.get("descripcion"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { ok: false, message: "Revisa los campos marcados.", fieldErrors };
  }

  const blocked = await firstExhausted([["lead", await clientIp()]]);
  if (blocked) return { ok: false, message: rateLimitMessage(blocked) };

  let attachmentPath: string | null = null;
  const file = formData.get("archivo");
  if (file instanceof File && file.size > 0) {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!allowedExtensions.includes(extension)) {
      return {
        ok: false,
        message: "Revisa el archivo.",
        fieldErrors: { archivo: "Sube un STL, 3MF, STEP, OBJ o una foto (JPG, PNG, WEBP, HEIC)." },
      };
    }
    if (file.size > MAX_FILE_BYTES) {
      return { ok: false, message: "Revisa el archivo.", fieldErrors: { archivo: "El archivo pesa más de 20 MB. Comprímelo o manda una foto." } };
    }
    attachmentPath = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${extension}`;
    const { error } = await createAdminClient()
      .storage.from("leads")
      .upload(attachmentPath, file, { contentType: file.type || "application/octet-stream" });
    if (error) {
      return { ok: false, message: `No se pudo subir el archivo: ${error.message}. Intenta sin archivo y te lo pedimos por WhatsApp.` };
    }
  }

  const { error } = await createPublicClient().from("leads").insert({
    contact: parsed.data.contact,
    description: parsed.data.description,
    attachment_path: attachmentPath,
  });
  if (error) return { ok: false, message: `No se guardó la solicitud: ${error.message}` };

  const estimate = file instanceof File && file.size > 0 ? await stlEstimate(file) : null;
  return {
    ok: true,
    message: estimate ?? "Recibimos tu solicitud. Te escribimos en menos de un día hábil.",
  };
}

/** Rango de precio para un STL (§9.3). Una foto o un 3MF sigue el camino de siempre. */
async function stlEstimate(file: File): Promise<string | null> {
  if (!file.name.toLowerCase().endsWith(".stl")) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("settings").select("value").eq("key", "pricing").maybeSingle();
    const pricing = parsePricingSettings(data?.value);
    const calibration = await loadCalibration(admin, pricing);
    const result = quoteStl(new Uint8Array(await file.arrayBuffer()), pricing, calibration);
    if (result.volumeCm3 <= 0) return null;
    if (!result.fits) {
      return "Recibimos tu solicitud. El STL no cabe en 256 mm de lado; lo revisamos y te decimos si se puede partir.";
    }
    const low = formatPesos(result.quote.low.priceCents);
    const high = formatPesos(result.quote.high.priceCents);
    return `Recibimos tu solicitud. Estimado del STL: entre ${low} y ${high}. Es un rango, no el precio final. Te confirmamos en menos de un día hábil.`;
  } catch {
    return null;
  }
}
