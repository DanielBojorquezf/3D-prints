"use server";

import { aiSettingsSchema, pricingSettingsSchema, withMachineRate } from "@impresiones/shared";
import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { managerRoles, requireRole } from "@/lib/auth";
import { toJson } from "@/lib/lab/json";
import { createClient } from "@/lib/supabase/server";

export type SettingsResult = { ok: boolean; message: string; errors?: string[] };

async function save(key: "pricing" | "ai", schema: z.ZodTypeAny, value: unknown, done: string): Promise<SettingsResult> {
  const user = await requireRole(managerRoles);
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revisa los campos marcados.",
      errors: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .upsert({ key, value: toJson(parsed.data), updated_by: user.id, updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: `No se guardó: ${error.message}` };
  revalidatePath("/admin/configuracion", "layout");
  revalidatePath("/admin/lab", "layout");
  revalidatePath("/admin/calculadora");
  return { ok: true, message: done };
}

export async function savePricingSettingsAction(value: unknown) {
  // La tarifa de máquina no se captura: siempre es desgaste + energía, calculada aquí y no en el navegador.
  const normalized = pricingSettingsSchema.transform(withMachineRate);
  return save(
    "pricing",
    normalized,
    value,
    "Costos guardados. Los precios sugeridos ya usan los valores nuevos.",
  );
}

export async function saveAiSettingsAction(value: unknown) {
  return save("ai", aiSettingsSchema, value, "Configuración de IA guardada.");
}
