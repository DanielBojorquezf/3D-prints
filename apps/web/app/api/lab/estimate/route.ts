import { salesChannels } from "@impresiones/shared";
import { z } from "zod";

import { getCurrentUser, staffRoleList } from "@/lib/auth";
import { loadCalibration, MAX_QUOTE_BYTES, quoteStl } from "@/lib/lab/quote";
import { quoteFromVolume } from "@/lib/pricing";
import { getPricingSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

const jsonSchema = z.object({
  volume_cm3: z
    .number({ invalid_type_error: "Escribe el volumen en cm³ como número." })
    .positive("El volumen debe ser mayor que 0 cm³.")
    .max((256 * 256 * 256) / 1000, "El volumen no cabe en la cama de 256 × 256 × 256 mm."),
  qty: z.number().int().min(1, "La cantidad mínima es 1.").max(500, "La cantidad máxima es 500.").default(1),
  channel: z.enum(salesChannels).default("web"),
  density_g_cm3: z.number().min(0.5).max(3).optional(),
  cost_per_kg_cents: z.number().int().min(0).max(1_000_000).optional(),
});

const problem = (status: number, message: string) => Response.json({ error: message }, { status });

/**
 * Cotización instantánea por volumen (§9.3).
 * JSON: { volume_cm3, qty?, channel? }  ·  multipart: campo `file` con un STL.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.role || !(staffRoleList as readonly string[]).includes(user.role)) return problem(401, "Inicia sesión con una cuenta del taller.");

  const supabase = await createClient();
  const pricing = await getPricingSettings(supabase);
  const calibration = await loadCalibration(supabase, pricing);
  const type = request.headers.get("content-type") ?? "";

  if (type.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return problem(400, "Adjunta el STL en el campo «file».");
    if (file.size > MAX_QUOTE_BYTES) return problem(413, "El STL pesa más de 60 MB. Cotízalo en el Lab.");
    const qty = Number(form?.get("qty") ?? 1);
    try {
      const result = quoteStl(new Uint8Array(await file.arrayBuffer()), pricing, calibration, { qty: Number.isFinite(qty) && qty > 0 ? qty : 1 });
      return Response.json({ estimated: true, ...result });
    } catch (cause) {
      return problem(422, cause instanceof Error ? cause.message : "El archivo no parece un STL válido.");
    }
  }

  const parsed = jsonSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem(400, parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "));
  const quote = quoteFromVolume(
    { volumeCm3: parsed.data.volume_cm3, qty: parsed.data.qty, channel: parsed.data.channel, densityGCm3: parsed.data.density_g_cm3, costPerKgCents: parsed.data.cost_per_kg_cents },
    calibration,
    pricing,
  );
  return Response.json({ estimated: true, quote, calibration, qty: parsed.data.qty, total_cents: quote.price.priceCents * parsed.data.qty });
}
