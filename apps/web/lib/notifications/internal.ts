import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type InternalAlertKind =
  "order_paid" | "low_stock" | "low_filament" | "job_failed" | "print_failed" | "over_cost";

export type InternalAlert = {
  kind: InternalAlertKind;
  title: string;
  body: string;
  /** Llave única: la misma alerta no se manda dos veces. */
  dedupeKey: string;
  orderId?: string | null;
};

type Delivery = { channel: "telegram" | "email"; recipient: string; ok: boolean; error?: string };

async function sendTelegram(text: string): Promise<Delivery | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return null;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10_000),
    });
    return {
      channel: "telegram",
      recipient: chatId,
      ok: response.ok,
      error: response.ok ? undefined : `${response.status}`,
    };
  } catch (error) {
    return { channel: "telegram", recipient: chatId, ok: false, error: String(error) };
  }
}

async function sendEmail(subject: string, text: string): Promise<Delivery | null> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const to = process.env.ALERT_EMAIL_TO;
  if (!key || !from || !to) return null;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: to.split(",").map((item) => item.trim()), subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    return {
      channel: "email",
      recipient: to,
      ok: response.ok,
      error: response.ok ? undefined : `${response.status}`,
    };
  } catch (error) {
    return { channel: "email", recipient: to, ok: false, error: String(error) };
  }
}

/**
 * Manda la alerta al equipo por Telegram y/o correo (lo que esté configurado) y la registra en
 * notification_log. Si la llave ya se registró, no hace nada.
 */
export async function sendInternalAlert(alert: InternalAlert) {
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("notification_log")
    .select("id")
    .like("dedupe_key", `${alert.dedupeKey}%`)
    .limit(1);
  if (existing && existing.length > 0) return "duplicate" as const;

  const text = `${alert.title}\n${alert.body}`;
  const deliveries = (
    await Promise.all([sendTelegram(text), sendEmail(alert.title, alert.body)])
  ).filter((item): item is Delivery => item !== null);

  const rows =
    deliveries.length > 0
      ? deliveries.map((delivery) => ({
          channel: delivery.channel,
          recipient: delivery.recipient,
          status: delivery.ok ? "sent" : "failed",
          error: delivery.error ?? null,
          dedupe_key: `${alert.dedupeKey}:${delivery.channel}`,
        }))
      : [
          {
            channel: "telegram",
            recipient: "sin configurar",
            status: "skipped",
            error:
              "Configura TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID o RESEND_API_KEY, EMAIL_FROM y ALERT_EMAIL_TO",
            dedupe_key: `${alert.dedupeKey}:none`,
          },
        ];

  const { error } = await admin.from("notification_log").insert(
    rows.map((row) => ({
      ...row,
      audience: "team",
      event: alert.kind,
      template: null,
      order_id: alert.orderId ?? null,
      payload: { title: alert.title, body: alert.body },
    })),
  );
  if (error) console.error(`notification_log (interna) no se guardó: ${error.message}`);
  return deliveries.some((delivery) => delivery.ok) ? ("sent" as const) : ("skipped" as const);
}
