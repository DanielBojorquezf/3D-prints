"use server";

import { eventForStatus, manualOrderSchema, orderStatuses, type OrderStatus } from "@impresiones/shared";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import type { ActionState } from "@/components/admin/ops/action-form";
import { catalogRoles, requireRole, staffRoleList } from "@/lib/auth";
import { notifyOrderEvent } from "@/lib/notifications";
import { INVENTORY_TAG } from "@/lib/store/availability";
import { createClient } from "@/lib/supabase/server";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

function refreshOrder(number?: string) {
  updateTag(INVENTORY_TAG);
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/cola");
  revalidatePath("/admin");
  if (number) revalidatePath(`/admin/pedidos/${number}`);
}

function notifyStatus(orderId: string, status: OrderStatus) {
  const event = eventForStatus(status);
  if (event) after(() => notifyOrderEvent(orderId, event));
}

const transitionSchema = z.object({
  orderId: z.string().uuid(),
  number: z.string().min(3),
  to: z.enum(orderStatuses),
  note: z.string().trim().max(300).default(""),
});

export async function transitionOrderAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(staffRoleList);
  const parsed = transitionSchema.safeParse({
    orderId: text(formData, "orderId"),
    number: text(formData, "number"),
    to: text(formData, "to"),
    note: text(formData, "note"),
  });
  if (!parsed.success) return { ok: false, message: "Acción no válida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("transition_order", {
    p_order_id: parsed.data.orderId,
    p_to: parsed.data.to,
    p_note: parsed.data.note || undefined,
  });
  if (error) return { ok: false, message: error.message };
  notifyStatus(parsed.data.orderId, data.status);
  refreshOrder(parsed.data.number);
  return { ok: true, message: "Estado actualizado." };
}

const pesosToCents = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Escribe el monto en pesos, por ejemplo 350 o 350.50.")
  .transform((value) => Math.round(Number(value) * 100));

export async function recordManualPaymentAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(catalogRoles);
  const parsed = z
    .object({
      orderId: z.string().uuid(),
      number: z.string().min(3),
      provider: z.enum(["cash", "transfer_manual"]),
      amount: pesosToCents,
      note: z.string().trim().max(300).default(""),
    })
    .safeParse({
      orderId: text(formData, "orderId"),
      number: text(formData, "number"),
      provider: text(formData, "provider"),
      amount: text(formData, "amount"),
      note: text(formData, "note"),
    });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa el pago." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_manual_payment", {
    p_order_id: parsed.data.orderId,
    p_provider: parsed.data.provider,
    p_amount_cents: parsed.data.amount,
    p_note: parsed.data.note,
  });
  if (error) return { ok: false, message: error.message };
  if (data.status === "paid") notifyStatus(parsed.data.orderId, "paid");
  refreshOrder(parsed.data.number);
  return { ok: true, message: data.status === "paid" ? "Pago registrado. El pedido pasó a pagado." : "Pago parcial registrado." };
}

export async function addOrderNote(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole(staffRoleList);
  const parsed = z
    .object({ orderId: z.string().uuid(), number: z.string(), message: z.string().trim().min(2, "Escribe la nota.").max(1000) })
    .safeParse({ orderId: text(formData, "orderId"), number: text(formData, "number"), message: text(formData, "message") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Escribe la nota." };
  const supabase = await createClient();
  const { error } = await supabase.from("order_events").insert({
    order_id: parsed.data.orderId,
    kind: "note",
    message: parsed.data.message,
    is_internal: true,
    actor_id: user.id,
  });
  if (error) return { ok: false, message: `No se guardó la nota: ${error.message}` };
  refreshOrder(parsed.data.number);
  return { ok: true, message: "Nota agregada." };
}

export async function updateOrderShipping(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(catalogRoles);
  const parsed = z
    .object({
      orderId: z.string().uuid(),
      number: z.string(),
      trackingCode: z.string().trim().max(80),
      internalNotes: z.string().trim().max(2000),
      needsReview: z.boolean(),
    })
    .safeParse({
      orderId: text(formData, "orderId"),
      number: text(formData, "number"),
      trackingCode: text(formData, "trackingCode"),
      internalNotes: text(formData, "internalNotes"),
      needsReview: formData.get("needsReview") === "on",
    });
  if (!parsed.success) return { ok: false, message: "Revisa los datos." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("orders")
    .update({
      tracking_code: parsed.data.trackingCode || null,
      internal_notes: parsed.data.internalNotes,
      needs_review: parsed.data.needsReview,
      ...(parsed.data.needsReview ? {} : { review_reason: null }),
    })
    .eq("id", parsed.data.orderId);
  if (error) return { ok: false, message: `No se guardó: ${error.message}` };
  refreshOrder(parsed.data.number);
  return { ok: true, message: "Datos del pedido guardados." };
}

export async function createManualOrderAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(catalogRoles);
  let items: unknown = [];
  try {
    items = JSON.parse(text(formData, "items") || "[]");
  } catch {
    return { ok: false, message: "No se pudieron leer los artículos." };
  }
  const shipping = text(formData, "shippingPesos").trim();
  const parsed = manualOrderSchema.safeParse({
    channel: text(formData, "channel"),
    name: text(formData, "name"),
    email: text(formData, "email"),
    phone: text(formData, "phone"),
    shippingMethod: text(formData, "shippingMethod"),
    shippingCents: shipping ? Math.round(Number(shipping) * 100) : 0,
    notes: text(formData, "notes"),
    items,
    markPaid: text(formData, "markPaid") || "no",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa el pedido." };
  const value = parsed.data;

  const supabase = await createClient();
  const { data: order, error } = await supabase.rpc("create_manual_order", {
    p_channel: value.channel,
    p_contact: { name: value.name, email: value.email, phone: value.phone },
    p_items: value.items.map((item) => ({
      variant_id: item.variantId,
      qty: item.qty,
      unit_price_cents: item.unitPriceCents,
      params: {
        ...(item.text ? { text: item.text } : {}),
        ...(item.colorName ? { colorName: item.colorName } : {}),
      },
    })),
    p_shipping_method: value.shippingMethod,
    p_shipping_cents: value.shippingCents,
    p_notes: value.notes,
  });
  if (error) return { ok: false, message: error.message };

  if (value.markPaid !== "no") {
    const { error: paymentError } = await supabase.rpc("record_manual_payment", {
      p_order_id: order.id,
      p_provider: value.markPaid,
      p_amount_cents: order.total_cents,
      p_note: "Pagado al registrar el pedido.",
    });
    if (paymentError) {
      refreshOrder();
      return { ok: false, message: `Pedido ${order.number} creado, pero el pago no se registró: ${paymentError.message}` };
    }
    notifyStatus(order.id, "paid");
  } else if (value.email) {
    after(() => notifyOrderEvent(order.id, "order_received"));
  }
  refreshOrder();
  redirect(`/admin/pedidos/${order.number}`);
}
