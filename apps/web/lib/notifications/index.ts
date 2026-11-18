import "server-only";

import { parseShippingSettings, type OrderEvent } from "@impresiones/shared";

import { siteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";

import { buildOrderEmail, type OrderEmailData } from "./email-templates";
import { whatsappChannel } from "./whatsapp";

export type { OrderEvent } from "@impresiones/shared";

export type OrderNotification = {
  orderId: string;
  event: OrderEvent;
  email: string | null;
  phone: string | null;
  data: OrderEmailData;
};

export type ChannelResult = { status: "sent" | "failed" | "skipped"; recipient: string; error?: string };

/** Un canal de aviso al cliente. Agrega canales nuevos (WhatsApp) a `channels`. */
export type NotificationChannel = {
  name: "email" | "whatsapp";
  send: (notification: OrderNotification) => Promise<ChannelResult>;
};

const emailChannel: NotificationChannel = {
  name: "email",
  async send(notification) {
    const to = notification.email;
    if (!to) return { status: "skipped", recipient: "", error: "El pedido no tiene correo." };
    const { subject, text } = buildOrderEmail(notification.event, notification.data);
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from) {
      console.info(`[correo sin enviar: falta RESEND_API_KEY o EMAIL_FROM] Para ${to} · ${subject}\n${text}`);
      return { status: "skipped", recipient: to, error: "RESEND_API_KEY o EMAIL_FROM vacíos" };
    }
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `${notification.orderId}:${notification.event}`,
        },
        body: JSON.stringify({ from, to: [to], subject, text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        return { status: "failed", recipient: to, error: `${response.status} ${(await response.text()).slice(0, 200)}` };
      }
      return { status: "sent", recipient: to };
    } catch (error) {
      return { status: "failed", recipient: to, error: String(error) };
    }
  },
};

export const channels: NotificationChannel[] = [emailChannel, whatsappChannel];

async function loadNotification(orderId: string, event: OrderEvent): Promise<OrderNotification | null> {
  const admin = createAdminClient();
  const [{ data: order }, { data: shipping }] = await Promise.all([
    admin
      .from("orders")
      .select(
        "id, number, contact_name, guest_email, guest_phone, total_cents, public_token, shipping_method, tracking_code, profile_id, payment_method, order_items ( product_name, variant_name, qty, params, created_at ), payments ( method, ticket_url, reference, expires_at, provider, created_at )",
      )
      .eq("id", orderId)
      .maybeSingle(),
    admin.from("settings").select("value").eq("key", "shipping").maybeSingle(),
  ]);
  if (!order) return null;

  let email = order.guest_email;
  if (!email && order.profile_id) {
    const { data: profile } = await admin.from("profiles").select("email").eq("id", order.profile_id).maybeSingle();
    email = profile?.email ?? null;
  }
  const payment = [...order.payments]
    .filter((item) => item.provider === "mercadopago")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  return {
    orderId,
    event,
    email,
    phone: order.guest_phone,
    data: {
      number: order.number,
      customerName: order.contact_name.split(" ")[0] ?? "",
      totalCents: order.total_cents,
      trackingUrl: `${siteUrl()}/pedido/${order.number}?t=${order.public_token}`,
      shippingMethod: order.shipping_method,
      trackingCode: order.tracking_code,
      items: [...order.order_items]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((item) => ({ productName: item.product_name, variantName: item.variant_name, qty: item.qty, params: item.params })),
      payment: payment
        ? { method: payment.method, ticketUrl: payment.ticket_url, reference: payment.reference, expiresAt: payment.expires_at }
        : null,
      pickupDetails: parseShippingSettings(shipping?.value).pickup.details,
      paymentMethod: order.payment_method,
      manualInstructions: parseShippingSettings(shipping?.value).manual_payment_instructions,
    },
  };
}

/**
 * Avisa al cliente por cada canal configurado. Nunca lanza: una falla de correo no debe tumbar un pago ni
 * un cambio de estado. Cada intento queda en notification_log y en la línea de tiempo interna del pedido.
 */
export async function notifyOrderEvent(orderId: string, event: OrderEvent) {
  try {
    const notification = await loadNotification(orderId, event);
    if (!notification) return;
    const admin = createAdminClient();
    for (const channel of channels) {
      let result: ChannelResult;
      try {
        result = await channel.send(notification);
      } catch (error) {
        result = { status: "failed", recipient: "", error: String(error) };
      }
      if (channel.name === "email") {
        await admin.from("notification_log").insert({
          channel: "email",
          audience: "customer",
          event,
          recipient: result.recipient || "sin correo",
          order_id: orderId,
          status: result.status,
          error: result.error ?? null,
        });
      }
      await admin.from("order_events").insert({
        order_id: orderId,
        kind: "notification",
        is_internal: true,
        message: `${channel.name}: ${event} ${result.status}${result.error ? ` (${result.error})` : ""}`,
      });
    }
  } catch (error) {
    console.error(`No se pudo avisar ${event} del pedido ${orderId}: ${String(error)}`);
  }
}
