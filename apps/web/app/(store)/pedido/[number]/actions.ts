"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { notifyOrderEvent } from "@/lib/notifications";
import { applyMercadoPagoOrder, createMercadoPagoOrder, MercadoPagoError, mercadoPagoConfig } from "@/lib/payments/mercadopago";
import { rejectionMessage } from "@/lib/payments/mercadopago-core";
import { createAdminClient } from "@/lib/supabase/admin";

export type PaymentActionResult = { ok: boolean; message: string };

const orderRef = z.object({ number: z.string().trim().min(3).max(20), token: z.string().trim().min(16).max(64) });

async function loadPendingOrder(number: string, token: string) {
  const { data } = await createAdminClient()
    .from("orders")
    .select("id, number, status, total_cents, guest_email, contact_name, payment_method")
    .eq("number", number.toUpperCase())
    .eq("public_token", token)
    .maybeSingle();
  return data;
}

/** Vuelve a generar la ficha de OXXO o SPEI si la primera llamada a Mercado Pago falló. */
export async function generatePaymentTicket(number: string, token: string): Promise<PaymentActionResult> {
  const ref = orderRef.safeParse({ number, token });
  if (!ref.success) return { ok: false, message: "El enlace del pedido no es válido. Ábrelo desde tu correo." };
  if (!mercadoPagoConfig().configured) return { ok: false, message: "El pago en línea no está disponible por ahora." };

  const order = await loadPendingOrder(ref.data.number, ref.data.token);
  if (!order) return { ok: false, message: "No encontramos el pedido. Revisa el enlace de tu correo." };
  if (order.status !== "pending_payment") return { ok: false, message: "Este pedido ya no espera pago." };
  if (order.payment_method !== "oxxo" && order.payment_method !== "spei") {
    return { ok: false, message: "Este pedido no se paga con ficha." };
  }

  try {
    const mpOrder = await createMercadoPagoOrder(
      { id: order.id, number: order.number, totalCents: order.total_cents, email: order.guest_email ?? "", name: order.contact_name },
      order.payment_method,
    );
    await applyMercadoPagoOrder(mpOrder, order.payment_method);
  } catch (problem) {
    console.error(`Ficha de pago de ${order.number}`, problem);
    return { ok: false, message: "Mercado Pago no respondió. Espera un minuto e intenta de nuevo." };
  }
  after(() => notifyOrderEvent(order.id, "payment_instructions"));
  refresh();
  return { ok: true, message: "Ficha de pago generada." };
}

const cardSchema = z.object({
  token: z.string().min(8).max(200),
  paymentMethodId: z.string().min(2).max(40),
  paymentTypeId: z.enum(["credit_card", "debit_card"]),
  installments: z.number().int().min(1).max(24),
  identification: z.object({ type: z.string().max(20), number: z.string().max(30) }).optional(),
});

/** Cobra con el token del Card Payment Brick. El monto sale del pedido, nunca del navegador. */
export async function payWithCard(number: string, token: string, card: unknown): Promise<PaymentActionResult> {
  const ref = orderRef.safeParse({ number, token });
  const data = cardSchema.safeParse(card);
  if (!ref.success || !data.success) return { ok: false, message: "Revisa los datos de la tarjeta e intenta de nuevo." };
  if (!mercadoPagoConfig().configured) return { ok: false, message: "El pago con tarjeta no está disponible por ahora." };

  const order = await loadPendingOrder(ref.data.number, ref.data.token);
  if (!order) return { ok: false, message: "No encontramos el pedido. Revisa el enlace de tu correo." };
  if (order.status !== "pending_payment") return { ok: false, message: "Este pedido ya está pagado o ya no espera pago." };

  try {
    const mpOrder = await createMercadoPagoOrder(
      { id: order.id, number: order.number, totalCents: order.total_cents, email: order.guest_email ?? "", name: order.contact_name },
      "card",
      data.data,
    );
    const applied = await applyMercadoPagoOrder(mpOrder, "card");
    const last = applied.at(-1);
    if (applied.some((payment) => payment.transitioned === "paid")) {
      after(() => notifyOrderEvent(order.id, "payment_confirmed"));
    }
    refresh();
    if (last?.status === "approved") return { ok: true, message: "Pago aprobado." };
    if (last?.status === "pending" || last?.status === "in_process") {
      return { ok: true, message: "Tu banco está revisando el pago. Te avisamos por correo en cuanto se apruebe." };
    }
    return { ok: false, message: rejectionMessage(last?.statusDetail) };
  } catch (problem) {
    console.error(`Pago con tarjeta de ${order.number}`, problem);
    if (problem instanceof MercadoPagoError && problem.status < 500) return { ok: false, message: rejectionMessage(problem.message) };
    return { ok: false, message: "Mercado Pago no respondió. No se hizo ningún cargo; intenta de nuevo en un minuto." };
  }
}
