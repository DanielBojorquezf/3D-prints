import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  amountToCents,
  buildOrderRequest,
  mapPaymentStatus,
  type CardData,
  type MpOrder,
  type MpPaymentStatus,
  type OrderForPayment,
} from "./mercadopago-core";

const API = "https://api.mercadopago.com";

export function mercadoPagoConfig() {
  const accessToken = process.env.MP_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN || "";
  const publicKey = process.env.NEXT_PUBLIC_MP_PUBLIC_KEY || process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY || "";
  const webhookSecret = process.env.MP_WEBHOOK_SECRET || process.env.MERCADOPAGO_WEBHOOK_SECRET || "";
  return { accessToken, publicKey, webhookSecret, configured: Boolean(accessToken && publicKey) };
}

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function mpFetch<T>(path: string, init: RequestInit & { idempotencyKey?: string }): Promise<T> {
  const { accessToken } = mercadoPagoConfig();
  if (!accessToken) throw new MercadoPagoError("Mercado Pago no está configurado (falta MP_ACCESS_TOKEN).", 503);
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
    },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const body = (await response.json().catch(() => ({}))) as T & { message?: string; errors?: { message?: string }[] };
  if (!response.ok) {
    const detail = body.errors?.map((error) => error.message).join("; ") || body.message || response.statusText;
    throw new MercadoPagoError(`Mercado Pago respondió ${response.status}: ${detail}`, response.status);
  }
  return body;
}

export function createMercadoPagoOrder(
  order: OrderForPayment,
  method: "card" | "oxxo" | "spei",
  card?: CardData,
): Promise<MpOrder> {
  // OXXO y SPEI: una sola ficha por pedido aunque se repita la petición. Tarjeta: un intento por token.
  const idempotencyKey = method === "card" ? `${order.id}:card:${card?.token ?? ""}` : `${order.id}:${method}`;
  return mpFetch<MpOrder>("/v1/orders", {
    method: "POST",
    body: JSON.stringify(buildOrderRequest(order, method, card)),
    idempotencyKey,
  });
}

export function getMercadoPagoOrder(id: string): Promise<MpOrder> {
  return mpFetch<MpOrder>(`/v1/orders/${encodeURIComponent(id)}`, { method: "GET" });
}

export type AppliedPayment = {
  orderId: string;
  status: MpPaymentStatus;
  statusDetail: string;
  transitioned: string | null;
  changed: boolean;
  ticketUrl: string | null;
};

/**
 * Guarda cada transacción de la order en `payments` con `record_provider_payment` (idempotente por
 * provider_payment_id). Si la suma aprobada cubre el total, la función SQL pasa el pedido a pagado.
 */
export async function applyMercadoPagoOrder(mpOrder: MpOrder, method?: string): Promise<AppliedPayment[]> {
  const orderId = mpOrder.external_reference;
  if (!orderId) return [];
  const admin = createAdminClient();
  const results: AppliedPayment[] = [];

  for (const payment of mpOrder.transactions?.payments ?? []) {
    const status = mapPaymentStatus(payment.status, payment.status_detail);
    const expires = payment.date_of_expiration ?? null;
    const { data, error } = await admin.rpc("record_provider_payment", {
      p_order_id: orderId,
      p_provider_order_id: mpOrder.id,
      p_provider_payment_id: payment.id,
      p_method: method ?? payment.payment_method?.id ?? "",
      p_status: status,
      p_status_detail: payment.status_detail ?? "",
      p_amount_cents: amountToCents(payment.amount),
      p_ticket_url: payment.payment_method?.ticket_url ?? undefined,
      p_reference: payment.payment_method?.reference ?? undefined,
      p_expires_at: expires ?? undefined,
      p_raw: JSON.parse(JSON.stringify(payment)),
    });
    if (error) throw new Error(`No se registró el pago ${payment.id}: ${error.message}`);
    const result = data as { changed: boolean; transitioned: string | null };
    results.push({
      orderId,
      status,
      statusDetail: payment.status_detail ?? "",
      transitioned: result.transitioned,
      changed: result.changed,
      ticketUrl: payment.payment_method?.ticket_url ?? null,
    });
  }
  return results;
}
