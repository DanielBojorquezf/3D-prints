import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import type { NotificationChannel } from "./index";
import {
  buildTemplatePayload,
  normalizeMexicanPhone,
  toWhatsAppMessage,
  whatsappConsentText,
  type WhatsAppEvent,
  type WhatsAppEventData,
} from "./whatsapp-templates";

export {
  normalizeMexicanPhone,
  whatsappConsentText,
  whatsappEvents,
  type WhatsAppEvent,
} from "./whatsapp-templates";

const apiVersion = () => process.env.WHATSAPP_API_VERSION || "v27.0";

export function isWhatsAppConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
}

type LogEntry = {
  event: string;
  template: string | null;
  recipient: string;
  orderId: string | null;
  status: "sent" | "failed" | "skipped";
  providerMessageId?: string | null;
  error?: string | null;
};

async function log(entry: LogEntry) {
  const { error } = await createAdminClient()
    .from("notification_log")
    .insert({
      channel: "whatsapp",
      audience: "customer",
      event: entry.event,
      template: entry.template,
      recipient: entry.recipient,
      order_id: entry.orderId,
      status: entry.status,
      provider_message_id: entry.providerMessageId ?? null,
      error: entry.error ?? null,
    });
  if (error) console.error(`notification_log (whatsapp) no se guardó: ${error.message}`);
}

/**
 * Guarda el consentimiento del checkout. Llamar desde la Server Action del checkout cuando el cliente marca
 * la casilla con `whatsappConsentText` como etiqueta. Devuelve el teléfono normalizado o un error para mostrar.
 */
export async function recordWhatsAppOptIn(input: {
  phone: string;
  profileId?: string | null;
  orderId?: string | null;
  source?: "checkout" | "cuenta" | "admin";
}): Promise<{ ok: true; phone: string } | { ok: false; message: string }> {
  const phone = normalizeMexicanPhone(input.phone);
  if (!phone) {
    return { ok: false, message: "Escribe un WhatsApp de 10 dígitos, por ejemplo 55 1234 5678." };
  }
  const { error } = await createAdminClient()
    .from("notification_optins")
    .upsert(
      {
        channel: "whatsapp",
        phone,
        profile_id: input.profileId ?? null,
        order_id: input.orderId ?? null,
        consent_text: whatsappConsentText,
        source: input.source ?? "checkout",
        opted_in_at: new Date().toISOString(),
        revoked_at: null,
      },
      { onConflict: "channel,phone" },
    );
  if (error) return { ok: false, message: `No se guardó el permiso de WhatsApp: ${error.message}` };
  return { ok: true, phone };
}

/** Marca la baja (por ejemplo, cuando el cliente responde BAJA). */
export async function revokeWhatsAppOptIn(rawPhone: string) {
  const phone = normalizeMexicanPhone(rawPhone);
  if (!phone) return;
  await createAdminClient()
    .from("notification_optins")
    .update({ revoked_at: new Date().toISOString() })
    .eq("channel", "whatsapp")
    .eq("phone", phone);
}

async function hasOptIn(phone: string) {
  const { data } = await createAdminClient()
    .from("notification_optins")
    .select("id")
    .eq("channel", "whatsapp")
    .eq("phone", phone)
    .is("revoked_at", null)
    .maybeSingle();
  return Boolean(data);
}

/** Canal para `channels` en lib/notifications/index.ts. Registra su propio envío en notification_log. */
export const whatsappChannel: NotificationChannel = {
  name: "whatsapp",
  async send(notification) {
    if (!notification.phone)
      return { status: "skipped", recipient: "", error: "El pedido no tiene teléfono." };
    const message = toWhatsAppMessage(notification.event, notification.data);
    if (!message)
      return {
        status: "skipped",
        recipient: notification.phone,
        error: "Evento sin plantilla de WhatsApp.",
      };
    const result = await sendWhatsAppTemplate({
      phone: notification.phone,
      event: message.event,
      data: message.data,
      orderId: notification.orderId,
    });
    return { status: result.status, recipient: notification.phone };
  },
};

/**
 * Envía la plantilla del evento si hay credenciales y opt-in vigente. Nunca lanza: registra el resultado en
 * notification_log para que una falla de WhatsApp no tumbe el cambio de estado del pedido.
 */
export async function sendWhatsAppTemplate(input: {
  phone: string;
  event: WhatsAppEvent;
  data: WhatsAppEventData;
  orderId?: string | null;
}) {
  const orderId = input.orderId ?? null;
  const phone = normalizeMexicanPhone(input.phone);
  if (!phone) {
    await log({
      event: input.event,
      template: null,
      recipient: input.phone,
      orderId,
      status: "skipped",
      error: "teléfono inválido",
    });
    return { status: "skipped" as const };
  }
  if (!(await hasOptIn(phone))) {
    await log({
      event: input.event,
      template: null,
      recipient: phone,
      orderId,
      status: "skipped",
      error: "sin opt-in",
    });
    return { status: "skipped" as const };
  }

  let payload;
  try {
    payload = buildTemplatePayload(phone, input.event, input.data);
  } catch (error) {
    await log({
      event: input.event,
      template: null,
      recipient: phone,
      orderId,
      status: "failed",
      error: String(error),
    });
    return { status: "failed" as const };
  }

  if (!isWhatsAppConfigured()) {
    await log({
      event: input.event,
      template: payload.template.name,
      recipient: phone,
      orderId,
      status: "skipped",
      error: "WHATSAPP_TOKEN o WHATSAPP_PHONE_ID vacíos",
    });
    return { status: "skipped" as const };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/${apiVersion()}/${process.env.WHATSAPP_PHONE_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const body = (await response.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string; code?: number };
    };
    if (!response.ok) {
      const message =
        `${response.status} ${body.error?.code ?? ""} ${body.error?.message ?? ""}`.trim();
      await log({
        event: input.event,
        template: payload.template.name,
        recipient: phone,
        orderId,
        status: "failed",
        error: message,
      });
      return { status: "failed" as const };
    }
    await log({
      event: input.event,
      template: payload.template.name,
      recipient: phone,
      orderId,
      status: "sent",
      providerMessageId: body.messages?.[0]?.id ?? null,
    });
    return { status: "sent" as const };
  } catch (error) {
    await log({
      event: input.event,
      template: payload.template.name,
      recipient: phone,
      orderId,
      status: "failed",
      error: String(error),
    });
    return { status: "failed" as const };
  }
}
