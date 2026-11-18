"use server";

import {
  filamentInputSchema,
  spoolPurchaseSchema,
  spoolStateSchema,
  spoolWeightSchema,
  stockAdjustSchema,
  stockItemInputSchema,
} from "@impresiones/shared";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import type { ActionState } from "@/components/admin/ops/action-form";
import { labRoles, requireRole, staffRoleList } from "@/lib/auth";
import { INVENTORY_TAG } from "@/lib/store/availability";
import { createClient } from "@/lib/supabase/server";

function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Revisa los datos.";
}

function done(message: string): ActionState {
  updateTag(INVENTORY_TAG);
  revalidatePath("/admin/inventario", "layout");
  revalidatePath("/admin");
  return { ok: true, message };
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

export async function saveFilament(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(labRoles);
  const parsed = filamentInputSchema.safeParse({
    id: text(formData, "id") || undefined,
    material: text(formData, "material"),
    brand: text(formData, "brand"),
    name: text(formData, "name"),
    colorName: text(formData, "colorName"),
    colorHex: text(formData, "colorHex"),
    densityGCm3: text(formData, "densityGCm3"),
    costPerKg: text(formData, "costPerKg"),
    minGrams: text(formData, "minGrams"),
    isAvailableForCustomers: formData.get("isAvailableForCustomers") === "on",
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const value = parsed.data;
  const row = {
    material: value.material,
    brand: value.brand,
    name: value.name,
    color_name: value.colorName,
    color_hex: value.colorHex.toUpperCase(),
    density_g_cm3: value.densityGCm3,
    cost_per_kg_cents: value.costPerKg,
    min_grams: value.minGrams,
    is_available_for_customers: value.isAvailableForCustomers,
  };
  const supabase = await createClient();
  const { error } = value.id
    ? await supabase.from("filaments").update(row).eq("id", value.id)
    : await supabase.from("filaments").insert(row);
  if (error) return { ok: false, message: `No se guardó el filamento: ${error.message}` };
  return done(value.id ? "Filamento guardado." : "Filamento agregado.");
}

export async function archiveFilament(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(labRoles);
  const id = z.string().uuid().safeParse(text(formData, "id"));
  if (!id.success) return { ok: false, message: "Filamento no válido." };
  const restore = formData.get("restore") === "1";
  const supabase = await createClient();
  const { error } = await supabase
    .from("filaments")
    .update({ archived_at: restore ? null : new Date().toISOString(), ...(restore ? {} : { is_available_for_customers: false }) })
    .eq("id", id.data);
  if (error) return { ok: false, message: `No se archivó: ${error.message}` };
  return done(restore ? "Filamento restaurado." : "Filamento archivado.");
}

export async function registerSpool(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(labRoles);
  const parsed = spoolPurchaseSchema.safeParse({
    filamentId: text(formData, "filamentId"),
    initialG: text(formData, "initialG"),
    cost: text(formData, "cost"),
    purchasedAt: text(formData, "purchasedAt"),
    note: text(formData, "note"),
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_spool", {
    p_filament_id: parsed.data.filamentId,
    p_initial_g: parsed.data.initialG,
    p_cost_cents: parsed.data.cost,
    p_purchased_at: parsed.data.purchasedAt,
    p_note: parsed.data.note,
  });
  if (error) return { ok: false, message: `No se registró el carrete: ${error.message}` };
  return done("Carrete registrado.");
}

export async function weighSpool(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(labRoles);
  const parsed = spoolWeightSchema.safeParse({
    spoolId: text(formData, "spoolId"),
    remainingG: text(formData, "remainingG"),
    note: text(formData, "note") || undefined,
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_spool_weight", {
    p_spool_id: parsed.data.spoolId,
    p_remaining_g: parsed.data.remainingG,
    p_note: parsed.data.note,
  });
  if (error) return { ok: false, message: `No se guardó el pesaje: ${error.message}` };
  return done("Pesaje guardado.");
}

export async function changeSpoolState(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(labRoles);
  const slot = text(formData, "amsSlot");
  const parsed = spoolStateSchema.safeParse({
    spoolId: text(formData, "spoolId"),
    status: text(formData, "status"),
    amsSlot: slot === "" ? null : slot,
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_spool_state", {
    p_spool_id: parsed.data.spoolId,
    p_status: parsed.data.status,
    p_ams_slot: parsed.data.amsSlot ?? undefined,
  });
  if (error) return { ok: false, message: `No se cambió el carrete: ${error.message}` };
  return done(
    parsed.data.status === "empty"
      ? "Carrete marcado vacío."
      : parsed.data.amsSlot
        ? `Carrete cargado en la ranura ${parsed.data.amsSlot}.`
        : "Carrete fuera del AMS.",
  );
}

export async function createStockItem(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const parsed = stockItemInputSchema.safeParse({
    variantId: text(formData, "variantId"),
    colorName: text(formData, "colorName"),
    label: text(formData, "label"),
    minQty: text(formData, "minQty") || "0",
    location: text(formData, "location"),
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("stock_items").insert({
    variant_id: parsed.data.variantId,
    params: parsed.data.colorName ? { colorName: parsed.data.colorName } : {},
    label: parsed.data.label,
    min_qty: parsed.data.minQty,
    location: parsed.data.location,
  });
  if (error) {
    return {
      ok: false,
      message: error.code === "23505" ? "Esa variante con ese color ya tiene existencias registradas." : `No se agregó: ${error.message}`,
    };
  }
  return done("Producto agregado al inventario. Registra las piezas con un ajuste de producción.");
}

export async function updateStockItem(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const parsed = z
    .object({
      id: z.string().uuid(),
      minQty: z.coerce.number().int().min(0).max(10_000),
      location: z.string().trim().max(80),
    })
    .safeParse({ id: text(formData, "id"), minQty: text(formData, "minQty"), location: text(formData, "location") });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("stock_items")
    .update({ min_qty: parsed.data.minQty, location: parsed.data.location })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, message: `No se guardó: ${error.message}` };
  return done("Mínimo y ubicación guardados.");
}

export async function adjustStock(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const parsed = stockAdjustSchema.safeParse({
    stockItemId: text(formData, "stockItemId"),
    delta: text(formData, "delta"),
    kind: text(formData, "kind") || "adjust",
    note: text(formData, "note"),
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_stock_item_id: parsed.data.stockItemId,
    p_delta: parsed.data.delta,
    p_note: parsed.data.note,
    p_kind: parsed.data.kind,
  });
  if (error) return { ok: false, message: `No se ajustó: ${error.message}` };
  return done(`Existencias ajustadas (${parsed.data.delta > 0 ? "+" : ""}${parsed.data.delta}).`);
}
