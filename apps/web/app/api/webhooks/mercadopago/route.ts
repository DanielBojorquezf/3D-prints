import { after, type NextRequest } from "next/server";

import { notifyOrderEvent } from "@/lib/notifications";
import { applyMercadoPagoOrder, getMercadoPagoOrder, mercadoPagoConfig } from "@/lib/payments/mercadopago";
import { verifyWebhookSignature } from "@/lib/payments/mercadopago-core";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Webhook de Mercado Pago (tópico `order`). La fuente de verdad es la order que pedimos a la API, no el
 * cuerpo del aviso. Es idempotente en dos niveles: `webhook_events` (un aviso se procesa una vez) y
 * `record_provider_payment` (un pago aprobado no se registra dos veces ni retrocede).
 */
export async function POST(request: NextRequest) {
  const { webhookSecret, accessToken } = mercadoPagoConfig();
  if (!webhookSecret || !accessToken) {
    return Response.json({ error: "Mercado Pago no está configurado." }, { status: 503 });
  }

  const raw = await request.text();
  let body: { type?: string; action?: string; data?: { id?: string } } = {};
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return Response.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  const url = new URL(request.url);
  const dataId = url.searchParams.get("data.id") ?? body.data?.id ?? null;
  const topic = url.searchParams.get("type") ?? body.type ?? "";
  const requestId = request.headers.get("x-request-id");

  const valid = verifyWebhookSignature({
    xSignature: request.headers.get("x-signature"),
    xRequestId: requestId,
    dataId,
    secret: webhookSecret,
    toleranceMs: 15 * 60_000,
  });
  if (!valid) return Response.json({ error: "Firma inválida." }, { status: 401 });

  if (topic !== "order" || !dataId) return Response.json({ ignored: true });

  const admin = createAdminClient();
  const eventKey = requestId ? `req:${requestId}` : `order:${dataId}:${body.action ?? ""}`;
  const { data: existing } = await admin
    .from("webhook_events")
    .select("id, processed_at")
    .eq("provider", "mercadopago")
    .eq("event_key", eventKey)
    .maybeSingle();
  if (existing?.processed_at) return Response.json({ duplicate: true });

  const eventId =
    existing?.id ??
    (
      await admin
        .from("webhook_events")
        .upsert(
          { provider: "mercadopago", event_key: eventKey, topic, payload: JSON.parse(raw || "{}") },
          { onConflict: "provider,event_key" },
        )
        .select("id")
        .single()
    ).data?.id;

  try {
    const mpOrder = await getMercadoPagoOrder(dataId);
    const applied = await applyMercadoPagoOrder(mpOrder);
    await admin.from("webhook_events").update({ processed_at: new Date().toISOString(), error: null }).eq("id", eventId ?? -1);

    const paid = applied.find((payment) => payment.transitioned === "paid");
    if (paid) after(() => notifyOrderEvent(paid.orderId, "payment_confirmed"));
    return Response.json({ ok: true });
  } catch (problem) {
    const message = problem instanceof Error ? problem.message : String(problem);
    console.error("Webhook de Mercado Pago", message);
    await admin.from("webhook_events").update({ error: message.slice(0, 500) }).eq("id", eventId ?? -1);
    // 500 para que Mercado Pago reintente.
    return Response.json({ error: "No se pudo procesar el aviso." }, { status: 500 });
  }
}
