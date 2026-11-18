"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { labRoles, requireRole } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";

export type LicenseState = { ok: boolean; message: string };

const licenseSchema = z
  .object({
    id: z.string().uuid(),
    license: z.enum(["own", "cc0", "cc_by", "commercial_purchased", "nc", "unknown"]),
    licenseName: z.string().trim().max(120),
    licenseUrl: z.union([z.literal(""), z.string().trim().url("El comprobante debe ser un enlace completo, con https://.")]),
    attributionText: z.string().trim().max(300),
    hasThirdPartyIp: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.license === "commercial_purchased" && !value.licenseUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["licenseUrl"],
        message: "Para una licencia comercial comprada, pega el enlace del recibo o de la licencia.",
      });
    }
    if (value.license === "cc_by" && !value.attributionText) {
      ctx.addIssue({
        code: "custom",
        path: ["attributionText"],
        message: "CC BY exige atribución. Escribe el texto que se mostrará en la tienda.",
      });
    }
  });

export async function updateModelLicense(_prev: LicenseState, formData: FormData): Promise<LicenseState> {
  await requireRole(labRoles);
  const parsed = licenseSchema.safeParse({
    id: formData.get("id"),
    license: formData.get("license"),
    licenseName: formData.get("licenseName") ?? "",
    licenseUrl: formData.get("licenseUrl") ?? "",
    attributionText: formData.get("attributionText") ?? "",
    hasThirdPartyIp: formData.get("hasThirdPartyIp") === "on",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const value = parsed.data;

  const supabase = await createClient();
  const { data: current } = await supabase.from("models").select("has_third_party_ip").eq("id", value.id).maybeSingle();
  if (current?.has_third_party_ip && !value.hasThirdPartyIp && !value.licenseUrl) {
    return {
      ok: false,
      message: "Para quitar la marca de terceros, pega el enlace del permiso por escrito del dueño de la marca.",
    };
  }

  const { error } = await supabase
    .from("models")
    .update({
      license: value.license,
      license_name: value.licenseName || null,
      license_url: value.licenseUrl || null,
      attribution_text: value.attributionText || null,
      has_third_party_ip: value.hasThirdPartyIp,
    })
    .eq("id", value.id);
  if (error) return { ok: false, message: `No se guardó la licencia: ${error.message}` };

  updateTag(CATALOG_TAG);
  revalidatePath("/admin/lab");
  revalidatePath(`/admin/lab/${value.id}`);
  revalidatePath("/admin/productos");
  return { ok: true, message: "Licencia guardada. Los productos ligados siguen en borrador hasta que los publiques." };
}
