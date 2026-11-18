/**
 * Plantillas de WhatsApp Business (Cloud API) para los eventos del §12. Cada plantilla se da de alta
 * en WhatsApp Manager con categoría "utility", idioma es_MX y parámetros con nombre; Meta la aprueba
 * antes de poder enviarla. El texto de `body` es el que se registra allá.
 */

export const whatsappEvents = [
  "order_received",
  "payment_instructions",
  "payment_confirmed",
  "printing",
  "ready_for_pickup",
  "shipped",
  "delivered",
] as const;

export type WhatsAppEvent = (typeof whatsappEvents)[number];

export type WhatsAppEventData = {
  orderNumber: string;
  customerName: string;
  totalText?: string;
  paymentMethod?: string;
  paymentLink?: string;
  paymentDeadline?: string;
  trackingUrl?: string;
  trackingCode?: string;
  pickupAddress?: string;
};

type TemplateDefinition = {
  name: string;
  body: string;
  params: (keyof WhatsAppEventData)[];
};

export const whatsappTemplates: Record<WhatsAppEvent, TemplateDefinition> = {
  order_received: {
    name: "pedido_recibido",
    body: "Hola {{customer_name}}, recibimos tu pedido {{order_number}} por {{total_text}}. Te avisamos por aquí cada vez que avance. Detalle: {{tracking_url}}",
    params: ["customerName", "orderNumber", "totalText", "trackingUrl"],
  },
  payment_instructions: {
    name: "instrucciones_pago",
    body: "Hola {{customer_name}}, para pagar tu pedido {{order_number}} en {{payment_method}} abre tu ficha: {{payment_link}} y paga antes de {{payment_deadline}}. Al confirmarse el pago empezamos a imprimir.",
    params: ["customerName", "orderNumber", "paymentMethod", "paymentLink", "paymentDeadline"],
  },
  payment_confirmed: {
    name: "pago_confirmado",
    body: "Hola {{customer_name}}, confirmamos el pago de tu pedido {{order_number}}. Ya está en la cola del taller. Detalle: {{tracking_url}}",
    params: ["customerName", "orderNumber", "trackingUrl"],
  },
  printing: {
    name: "pedido_imprimiendo",
    body: "Hola {{customer_name}}, tu pedido {{order_number}} ya se está imprimiendo. Sigue su avance: {{tracking_url}}",
    params: ["customerName", "orderNumber", "trackingUrl"],
  },
  ready_for_pickup: {
    name: "pedido_listo",
    body: "Hola {{customer_name}}, tu pedido {{order_number}} está listo para recoger en {{pickup_address}}. Trae el número de pedido.",
    params: ["customerName", "orderNumber", "pickupAddress"],
  },
  shipped: {
    name: "pedido_enviado",
    body: "Hola {{customer_name}}, enviamos tu pedido {{order_number}} con la guía {{tracking_code}}. Detalle: {{tracking_url}}",
    params: ["customerName", "orderNumber", "trackingCode", "trackingUrl"],
  },
  delivered: {
    name: "pedido_entregado",
    body: "Hola {{customer_name}}, tu pedido {{order_number}} aparece como entregado. Si algo no llegó bien, responde a este mensaje.",
    params: ["customerName", "orderNumber"],
  },
};

/** Datos que arma notifyOrderEvent (lib/notifications/index.ts) para el correo; WhatsApp usa los mismos. */
export type OrderMessageData = {
  number: string;
  customerName: string;
  totalCents: number;
  trackingUrl: string;
  shippingMethod: "pickup" | "local_delivery" | "parcel";
  trackingCode: string | null;
  payment: { method: string; ticketUrl: string | null; expiresAt: string | null } | null;
  pickupDetails: string;
};

const paymentMethodNames: Record<string, string> = {
  oxxo: "OXXO",
  spei: "SPEI",
  clabe: "SPEI",
  bank_transfer: "SPEI",
};

const deadlineFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

/**
 * Traduce el evento del pedido a una plantilla de WhatsApp. Devuelve null si ese evento no se manda por
 * WhatsApp (expirado, cancelado) o si faltan datos (guía sin número, ficha sin enlace).
 */
export function toWhatsAppMessage(
  event: string,
  data: OrderMessageData,
): { event: WhatsAppEvent; data: WhatsAppEventData } | null {
  const base: WhatsAppEventData = {
    orderNumber: data.number,
    customerName: data.customerName || "cliente",
    trackingUrl: data.trackingUrl,
  };
  switch (event) {
    case "order_received":
      return {
        event,
        data: {
          ...base,
          totalText: new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
            data.totalCents / 100,
          ),
        },
      };
    case "payment_instructions":
      if (!data.payment?.ticketUrl) return null;
      return {
        event,
        data: {
          ...base,
          paymentMethod:
            paymentMethodNames[data.payment.method] ?? data.payment.method.toUpperCase(),
          paymentLink: data.payment.ticketUrl,
          paymentDeadline: data.payment.expiresAt
            ? deadlineFormat.format(new Date(data.payment.expiresAt))
            : "la fecha que indica la ficha",
        },
      };
    case "payment_confirmed":
    case "printing":
      return { event, data: base };
    case "ready":
      if (data.shippingMethod !== "pickup") return null;
      return {
        event: "ready_for_pickup",
        data: { ...base, pickupAddress: data.pickupDetails || "el taller" },
      };
    case "shipped":
      if (!data.trackingCode) return null;
      return { event, data: { ...base, trackingCode: data.trackingCode } };
    case "delivered":
    case "picked_up":
      return { event: "delivered", data: base };
    default:
      return null;
  }
}

export const whatsappConsentText =
  "Acepto recibir por WhatsApp avisos de mi pedido (pago, impresión, envío y entrega). Puedo darme de baja respondiendo BAJA.";

/**
 * Normaliza un teléfono de México a E.164 (+52 y 10 dígitos). Acepta espacios, guiones, 52, +52 y el
 * antiguo 521 de celulares. Devuelve null si no es un número válido de 10 dígitos.
 */
export function normalizeMexicanPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  let local = digits;
  if (local.length === 13 && local.startsWith("521")) local = local.slice(3);
  else if (local.length === 12 && local.startsWith("52")) local = local.slice(2);
  if (!/^[1-9]\d{9}$/.test(local)) return null;
  return `+52${local}`;
}

function snakeCase(value: string) {
  return value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/** Recorta y limpia el texto: WhatsApp rechaza saltos de línea, tabs y más de 4 espacios en parámetros. */
function cleanParam(value: string) {
  return value
    .replace(/[\n\t]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, 300);
}

export type WhatsAppPayload = {
  messaging_product: "whatsapp";
  recipient_type: "individual";
  to: string;
  type: "template";
  template: {
    name: string;
    language: { code: string };
    components: {
      type: "body";
      parameters: { type: "text"; parameter_name: string; text: string }[];
    }[];
  };
};

export class MissingTemplateParamError extends Error {}

/** Arma el cuerpo de POST /<PHONE_NUMBER_ID>/messages. Falla si falta un parámetro de la plantilla. */
export function buildTemplatePayload(
  phoneE164: string,
  event: WhatsAppEvent,
  data: WhatsAppEventData,
): WhatsAppPayload {
  const template = whatsappTemplates[event];
  const parameters = template.params.map((key) => {
    const value = data[key];
    if (!value || !value.trim()) {
      throw new MissingTemplateParamError(`Falta «${key}» para la plantilla ${template.name}.`);
    }
    return { type: "text" as const, parameter_name: snakeCase(key), text: cleanParam(value) };
  });
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phoneE164.replace(/^\+/, ""),
    type: "template",
    template: {
      name: template.name,
      language: { code: "es_MX" },
      components: [{ type: "body", parameters }],
    },
  };
}
