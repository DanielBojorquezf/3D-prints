import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Partes puras de la integración con Mercado Pago Checkout API (orders), según la documentación de
 * noviembre de 2026: POST /v1/orders con `transactions.payments[]`, OXXO como `ticket`, SPEI como
 * `clabe`/`bank_transfer`, y webhooks del tópico `order` firmados en `x-signature`.
 */

export type MpPaymentStatus = "pending" | "in_process" | "approved" | "rejected" | "cancelled" | "expired" | "refunded";

export type MpOrderPayment = {
  id: string;
  amount: string;
  paid_amount?: string;
  status: string;
  status_detail?: string;
  expiration_time?: string;
  date_of_expiration?: string;
  payment_method?: {
    id?: string;
    type?: string;
    ticket_url?: string;
    reference?: string;
    barcode_content?: string;
  };
};

export type MpOrder = {
  id: string;
  status: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  transactions?: { payments?: MpOrderPayment[] };
};

/** Estado de una transacción de la order → estado de `payments`. */
export function mapPaymentStatus(status: string, statusDetail = ""): MpPaymentStatus {
  if (statusDetail === "expired") return "expired";
  switch (status) {
    case "processed":
    case "accredited":
    case "approved":
      return "approved";
    case "action_required":
    case "created":
    case "pending":
      return "pending";
    case "processing":
    case "in_process":
      return "in_process";
    case "failed":
    case "rejected":
      return "rejected";
    case "canceled":
    case "cancelled":
      return "cancelled";
    case "expired":
      return "expired";
    case "refunded":
    case "charged_back":
      return "refunded";
    default:
      return "pending";
  }
}

/** "50.00" → 5000 centavos, sin errores de coma flotante. */
export function amountToCents(amount: string | number | undefined) {
  if (amount === undefined) return 0;
  const [pesos, decimals = ""] = String(amount).split(".");
  return Number(pesos) * 100 + Number((decimals + "00").slice(0, 2));
}

export function centsToAmount(cents: number) {
  return (cents / 100).toFixed(2);
}

/**
 * Verifica `x-signature` (`ts=…,v1=…`): HMAC-SHA256 con la firma secreta sobre
 * `id:<data.id en minúsculas>;request-id:<x-request-id>;ts:<ts>;`. Omite las partes que no lleguen.
 */
export function verifyWebhookSignature(input: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
  nowMs?: number;
  toleranceMs?: number;
}): boolean {
  if (!input.xSignature || !input.secret) return false;
  const parts = Object.fromEntries(
    input.xSignature.split(",").map((part) => {
      const [key, ...rest] = part.split("=");
      return [key.trim(), rest.join("=").trim()];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  if (input.toleranceMs !== undefined) {
    const tsMs = ts.length > 10 ? Number(ts) : Number(ts) * 1000;
    if (!Number.isFinite(tsMs) || Math.abs((input.nowMs ?? Date.now()) - tsMs) > input.toleranceMs) return false;
  }

  let manifest = "";
  if (input.dataId) manifest += `id:${/^[a-z0-9]+$/i.test(input.dataId) ? input.dataId.toLowerCase() : input.dataId};`;
  if (input.xRequestId) manifest += `request-id:${input.xRequestId};`;
  manifest += `ts:${ts};`;

  const expected = createHmac("sha256", input.secret).update(manifest).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(v1, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export type OrderForPayment = {
  id: string;
  number: string;
  totalCents: number;
  email: string;
  name: string;
};

export type CardData = {
  token: string;
  paymentMethodId: string;
  paymentTypeId: "credit_card" | "debit_card";
  installments: number;
  identification?: { type: string; number: string };
};

/** Cuerpo de POST /v1/orders para cada método. */
export function buildOrderRequest(order: OrderForPayment, method: "card" | "oxxo" | "spei", card?: CardData) {
  const amount = centsToAmount(order.totalCents);
  const [firstName, ...rest] = order.name.trim().split(/\s+/);
  const paymentMethod =
    method === "oxxo"
      ? { id: "oxxo", type: "ticket" }
      : method === "spei"
        ? { id: "clabe", type: "bank_transfer" }
        : {
            id: card?.paymentMethodId ?? "",
            type: card?.paymentTypeId ?? "credit_card",
            token: card?.token ?? "",
            installments: card?.installments ?? 1,
          };

  return {
    type: "online",
    processing_mode: "automatic",
    external_reference: order.id,
    description: `Pedido ${order.number}`,
    total_amount: amount,
    payer: {
      email: order.email,
      first_name: firstName || undefined,
      last_name: rest.join(" ") || undefined,
      ...(card?.identification?.number ? { identification: card.identification } : {}),
    },
    transactions: {
      payments: [
        {
          amount,
          ...(method === "card" ? {} : { expiration_time: "P3D" }),
          payment_method: paymentMethod,
        },
      ],
    },
  };
}

/** Mensaje claro para una tarjeta rechazada. */
export function rejectionMessage(statusDetail: string | undefined) {
  const detail = statusDetail ?? "";
  if (/insufficient/.test(detail)) return "La tarjeta no tiene fondos suficientes. Prueba con otra tarjeta o paga en OXXO.";
  if (/security_code|cvv/.test(detail)) return "El código de seguridad no coincide. Revisa los 3 dígitos de atrás de la tarjeta.";
  if (/expiration|expired_card/.test(detail)) return "La fecha de vencimiento no coincide. Revísala e intenta de nuevo.";
  if (/call_for_authorize|call_for_auth/.test(detail)) return "Tu banco pide que autorices el pago. Llámale y vuelve a intentar.";
  if (/duplicated/.test(detail)) return "Ya hiciste un pago igual hace poco. Revisa tu estado de cuenta antes de repetirlo.";
  if (/high_risk|fraud|blacklist/.test(detail)) return "Mercado Pago no aprobó el pago por seguridad. Prueba con otra tarjeta o paga en OXXO.";
  return "El banco rechazó la tarjeta. Prueba con otra tarjeta o paga en OXXO o SPEI.";
}
