"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import type { ActionState } from "@/components/admin/ops/action-form";
import { requireRole, staffRoleList } from "@/lib/auth";
import { notifyOrderEvent } from "@/lib/notifications";
import { INVENTORY_TAG } from "@/lib/store/availability";
import { createClient } from "@/lib/supabase/server";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

function refreshQueue() {
  updateTag(INVENTORY_TAG);
  revalidatePath("/admin/cola");
  revalidatePath("/admin/pedidos", "layout");
  revalidatePath("/admin/inventario", "layout");
  revalidatePath("/admin");
}

export async function startPrintJob(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const id = z.string().uuid().safeParse(text(formData, "jobId"));
  if (!id.success) return { ok: false, message: "Trabajo no válido." };
  const supabase = await createClient();
  const { data: before } = await supabase.from("print_jobs").select("order_id, orders ( status )").eq("id", id.data).maybeSingle();
  const { data, error } = await supabase.rpc("start_print_job", { p_job_id: id.data });
  if (error) return { ok: false, message: error.message };
  if (data.order_id && before?.orders?.status !== "printing") {
    const orderId = data.order_id;
    after(() => notifyOrderEvent(orderId, "printing"));
  }
  refreshQueue();
  return { ok: true, message: "Impresión iniciada." };
}

/** Lee los gramos por carrete del formulario (`g_<spoolId>`). */
function consumptionFrom(formData: FormData) {
  const rows: { spool_id: string; grams: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("g_")) continue;
    const spoolId = key.slice(2);
    const grams = Number(String(value).replace(",", "."));
    if (!z.string().uuid().safeParse(spoolId).success) continue;
    if (!Number.isFinite(grams) || grams < 0 || grams > 5000) return { error: "Los gramos deben ir de 0 a 5000 por carrete." } as const;
    if (grams > 0) rows.push({ spool_id: spoolId, grams: Math.round(grams * 100) / 100 });
  }
  return { rows } as const;
}

export async function finishPrintJob(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const parsed = z
    .object({
      jobId: z.string().uuid(),
      status: z.enum(["done", "failed"]),
      failureReason: z.string().trim().max(300),
    })
    .safeParse({ jobId: text(formData, "jobId"), status: text(formData, "status"), failureReason: text(formData, "failureReason") });
  if (!parsed.success) return { ok: false, message: "Revisa el formulario." };
  if (parsed.data.status === "failed" && parsed.data.failureReason.length < 3) {
    return { ok: false, message: "Escribe qué falló, por ejemplo «Se despegó de la placa en la capa 20»." };
  }
  const consumption = consumptionFrom(formData);
  if ("error" in consumption) return { ok: false, message: consumption.error ?? "Revisa los gramos." };
  if (parsed.data.status === "done" && consumption.rows.length === 0) {
    return { ok: false, message: "Anota los gramos que usó cada carrete (los ves en Bambu Studio o Handy al terminar)." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finish_print_job", {
    p_job_id: parsed.data.jobId,
    p_status: parsed.data.status,
    p_consumption: consumption.rows,
    p_failure_reason: parsed.data.status === "failed" ? parsed.data.failureReason : undefined,
  });
  if (error) return { ok: false, message: error.message };
  refreshQueue();
  const total = consumption.rows.reduce((sum, row) => sum + row.grams, 0);
  return {
    ok: true,
    message:
      parsed.data.status === "done"
        ? `Impresión terminada; se descontaron ${total} g.${data.stock_item_id ? " Las piezas entraron a existencias." : ""}`
        : `Falla registrada (${total} g de merma). La reimpresión ya está en la cola.`,
  };
}

export async function setJobPriority(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const parsed = z
    .object({ jobId: z.string().uuid(), priority: z.coerce.number().int().min(-10).max(100) })
    .safeParse({ jobId: text(formData, "jobId"), priority: text(formData, "priority") });
  if (!parsed.success) return { ok: false, message: "La prioridad va de -10 a 100." };
  const supabase = await createClient();
  const { error } = await supabase.from("print_jobs").update({ priority: parsed.data.priority }).eq("id", parsed.data.jobId);
  if (error) return { ok: false, message: error.message };
  refreshQueue();
  return { ok: true, message: "Prioridad guardada." };
}

/** Trabajo para reponer existencias (sin pedido). */
export async function queueStockPrint(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const parsed = z
    .object({
      stockItemId: z.string().uuid("Elige el producto."),
      qty: z.coerce.number().int().min(1).max(200),
      hours: z.coerce.number().min(0).max(200),
    })
    .safeParse({ stockItemId: text(formData, "stockItemId"), qty: text(formData, "qty"), hours: text(formData, "hours") || "0" });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa el trabajo." };
  const supabase = await createClient();
  const { data: item } = await supabase
    .from("stock_items")
    .select("id, variant_id, params, variants ( name, model_version_id, slice_result_id, products ( name ) )")
    .eq("id", parsed.data.stockItemId)
    .maybeSingle();
  if (!item) return { ok: false, message: "Ese producto no tiene existencias registradas." };
  const colorName = (item.params as { colorName?: string } | null)?.colorName;
  const { data: filament } = colorName
    ? await supabase.from("filaments").select("color_name, color_hex").eq("color_name", colorName).is("archived_at", null).limit(1).maybeSingle()
    : { data: null };
  const { error } = await supabase.from("print_jobs").insert({
    stock_item_id: item.id,
    variant_id: item.variant_id,
    model_version_id: item.variants?.model_version_id ?? null,
    slice_result_id: item.variants?.slice_result_id ?? null,
    title: [item.variants?.products?.name, item.variants?.name, colorName].filter(Boolean).join(" · "),
    qty: parsed.data.qty,
    estimated_seconds: parsed.data.hours > 0 ? Math.round(parsed.data.hours * 3600) : null,
    colors: filament ? [{ color_name: filament.color_name, color_hex: filament.color_hex }] : [],
    notes: "Reposición de existencias",
  });
  if (error) return { ok: false, message: `No se agregó a la cola: ${error.message}` };
  refreshQueue();
  return { ok: true, message: "Trabajo de reposición en la cola." };
}
