"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { studioAspects, studioPrompt, type StudioAspect, type StudioBackground } from "@/lib/catalog/studio-prompt";
import { catalogRoles, requireRole } from "@/lib/auth";
import { spendStatus, monthSpendUsd } from "@/lib/ai/spend";
import { getAiSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

const backgrounds = ["estudio", "escritorio", "colgado", "pared", "otro"] as const satisfies readonly StudioBackground[];

const referencePathSchema = z
  .string()
  .trim()
  .regex(/^referencias\/[0-9a-f-]{36}\.(jpg|png|webp)$/i, "La imagen de referencia no es válida. Vuelve a subirla.");

const inputSchema = z.object({
  productId: z.string().uuid(),
  background: z.enum(backgrounds),
  backgroundNote: z.string().trim().max(200).default(""),
  extras: z.string().trim().max(400).default(""),
  pieceText: z.string().trim().max(40).default(""),
  aspect: z.enum(studioAspects),
  referencePath: referencePathSchema.optional(),
});

export type StudioPhotoResult = { ok: true; path: string; alt: string } | { ok: false; message: string };

const imageModel = "gemini-3-pro-image";

function blockedReason(license: string | null, thirdParty: boolean | null) {
  if (thirdParty) return "Este producto usa un personaje o una marca de terceros. No se genera la foto de la tienda.";
  if (license === "nc" || license === "unknown") {
    return "Este producto está ligado a un modelo con licencia no comercial o desconocida. No se genera la foto de la tienda.";
  }
  return null;
}

async function referenceImage(storagePath: string | null, supabase: Awaited<ReturnType<typeof createClient>>) {
  if (!storagePath || storagePath.startsWith("http")) return null;
  if (storagePath.startsWith("/")) {
    const relative = storagePath.replace(/^\/+/, "");
    if (relative.includes("..")) return null;
    const candidates = [path.join(process.cwd(), "public", relative), path.join(process.cwd(), "apps", "web", "public", relative)];
    for (const file of candidates) {
      try {
        const bytes = await readFile(file);
        const mime = file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : "image/jpeg";
        return { mime, data: bytes.toString("base64") };
      } catch {
        // El otro candidato puede ser el bueno según desde dónde arrancó Next.
      }
    }
    return null;
  }
  const downloaded = await downloadImage("store-media", storagePath, supabase);
  return downloaded;
}

async function downloadImage(
  bucket: "store-media" | "models",
  storagePath: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  const { data, error } = await supabase.storage.from(bucket).download(storagePath);
  if (error || !data) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  const fromName = storagePath.endsWith(".jpg") || storagePath.endsWith(".jpeg") ? "image/jpeg" : storagePath.endsWith(".webp") ? "image/webp" : "image/png";
  return { mime: data.type && data.type.startsWith("image/") ? data.type : fromName, data: bytes.toString("base64") };
}

const referenceTypes = ["image/jpeg", "image/png", "image/webp"] as const;

/** Guarda la foto que Gemini debe seguir. No entra a la galería del producto. */
export async function uploadStudioReference(formData: FormData): Promise<{ ok: boolean; message: string; path?: string }> {
  await requireRole(catalogRoles);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Elige una imagen de referencia." };
  if (!referenceTypes.includes(file.type as (typeof referenceTypes)[number])) {
    return { ok: false, message: "La referencia va en JPG, PNG o WEBP." };
  }
  if (file.size > 8 * 1024 * 1024) return { ok: false, message: "La referencia pesa más de 8 MB. Redúcela antes de subirla." };

  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/webp" ? "webp" : "png";
  const storagePath = `referencias/${crypto.randomUUID()}.${extension}`;
  const supabase = await createClient();
  const { error } = await supabase.storage.from("store-media").upload(storagePath, file, { contentType: file.type });
  if (error) return { ok: false, message: `No se subió la referencia: ${error.message}` };
  return { ok: true, message: "Imagen de referencia lista.", path: storagePath };
}

/** Genera una foto de estudio y la deja en la galería del formulario. No se publica hasta Guardar. */
export async function generateStudioPhotoAction(input: z.input<typeof inputSchema>): Promise<StudioPhotoResult> {
  await requireRole(catalogRoles);
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa el formulario de la foto." };
  if (parsed.data.background === "otro" && parsed.data.backgroundNote.length < 3) {
    return { ok: false, message: "Describe el fondo que quieres, por ejemplo «sobre un escritorio junto a una ventana»." };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      message: "Falta GEMINI_API_KEY en apps/web/.env.local. Agrégala y reinicia el servidor para generar fotos.",
    };
  }

  const supabase = await createClient();
  const settings = await getAiSettings(supabase);
  const spend = spendStatus(await monthSpendUsd(supabase), settings);
  if (spend.level === "blocked") return { ok: false, message: spend.message ?? "Se alcanzó el límite mensual de IA." };

  const { data: product, error } = await supabase
    .from("products")
    .select("name, variants ( model_versions ( render_png_path, models ( license, has_third_party_ip ) ) ), product_images ( storage_path, sort )")
    .eq("id", parsed.data.productId)
    .maybeSingle();
  if (error || !product) return { ok: false, message: "No se encontró el producto." };

  for (const variant of product.variants) {
    const model = variant.model_versions?.models;
    const reason = blockedReason(model?.license ?? null, model?.has_third_party_ip ?? null);
    if (reason) return { ok: false, message: reason };
  }

  const chosen = parsed.data.referencePath ? await downloadImage("store-media", parsed.data.referencePath, supabase) : null;
  if (parsed.data.referencePath && !chosen) {
    return { ok: false, message: "No encuentro la imagen de referencia. Vuelve a subirla." };
  }

  const renderPath = product.variants.map((variant) => variant.model_versions?.render_png_path).find((path) => path) ?? null;
  const linkedWithoutRender = product.variants.some((variant) => variant.model_versions && !variant.model_versions.render_png_path);
  if (!chosen && !renderPath && linkedWithoutRender) {
    return {
      ok: false,
      message: "Sube una imagen de referencia, o espera a que termine el análisis del modelo. Gemini no recibe el archivo 3MF.",
    };
  }

  const render = !chosen && renderPath ? await downloadImage("models", renderPath, supabase) : null;
  const cover = [...product.product_images].sort((a, b) => a.sort - b.sort)[0]?.storage_path ?? null;
  const reference = chosen ?? render ?? (await referenceImage(cover, supabase));
  const referenceKind = chosen || (reference && !render) ? "photo" : render ? "render" : undefined;
  const prompt = studioPrompt({
    productName: product.name,
    background: parsed.data.background,
    backgroundNote: parsed.data.backgroundNote,
    extras: parsed.data.extras,
    pieceText: parsed.data.pieceText,
    hasReference: reference !== null,
    referenceKind,
  });

  const parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] = [];
  if (reference) parts.push({ inlineData: { mimeType: reference.mime, data: reference.data } });
  parts.push({ text: prompt });

  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${imageModel}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: parsed.data.aspect satisfies StudioAspect, imageSize: "2K" },
        },
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    return { ok: false, message: "Gemini no respondió a tiempo. Inténtalo otra vez." };
  }

  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[];
  } | null;
  if (!response.ok) {
    return { ok: false, message: `Gemini no generó la foto: ${body?.error?.message ?? `respuesta ${response.status}`}.` };
  }

  const inline = body?.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
  if (!inline?.data) return { ok: false, message: "Gemini respondió sin imagen. Prueba con otro fondo o un texto más corto." };

  const mime = inline.mimeType === "image/jpeg" ? "image/jpeg" : "image/png";
  const extension = mime === "image/jpeg" ? "jpg" : "png";
  const bytes = Buffer.from(inline.data, "base64");
  if (bytes.length < 1000) return { ok: false, message: "La imagen llegó vacía. Inténtalo otra vez." };
  if (bytes.length > 20 * 1024 * 1024) return { ok: false, message: "La imagen pesa más de 20 MB. No se guardó." };

  const storagePath = `productos/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from("store-media").upload(storagePath, bytes, { contentType: mime });
  if (uploadError) return { ok: false, message: `La foto se generó, pero no se pudo guardar: ${uploadError.message}` };

  return { ok: true, path: storagePath, alt: `Foto de estudio de ${product.name}` };
}
