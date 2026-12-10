import { describeParams, formatPesos, type OrderEvent } from "@impresiones/shared";

import { shopName } from "../store/brand";

export type OrderEmailData = {
  number: string;
  customerName: string;
  totalCents: number;
  trackingUrl: string;
  shippingMethod: "pickup" | "local_delivery" | "parcel";
  trackingCode: string | null;
  items: { productName: string; variantName: string; qty: number; params: unknown }[];
  payment: { method: string; ticketUrl: string | null; reference: string | null; expiresAt: string | null } | null;
  pickupDetails: string;
  /** Método elegido en el checkout (card, oxxo, spei, manual). */
  paymentMethod?: string | null;
  manualInstructions?: string;
};

const deadline = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

function itemLines(data: OrderEmailData) {
  return data.items
    .map((item) => {
      const detail = [item.variantName, describeParams(item.params)].filter(Boolean).join(" · ");
      return `• ${item.qty} × ${item.productName}${detail ? ` (${detail})` : ""}`;
    })
    .join("\n");
}

/** Asunto y cuerpo en texto plano por evento. Pura para poder probarla. */
export function buildOrderEmail(event: OrderEvent, data: OrderEmailData): { subject: string; text: string } {
  const hello = `Hola ${data.customerName || "cliente"},`;
  const footer = `\n\nSigue tu pedido aquí: ${data.trackingUrl}\n\n${shopName} · impresión 3D bajo pedido`;
  const total = formatPesos(data.totalCents);

  switch (event) {
    case "order_received":
      return {
        subject: `Recibimos tu pedido ${data.number}`,
        text: `${hello}\n\nRecibimos tu pedido ${data.number} por ${total}.\n\n${itemLines(data)}\n\nTe avisamos en cuanto se confirme el pago.${footer}`,
      };
    case "payment_instructions": {
      if (data.paymentMethod === "manual" || (!data.payment && data.paymentMethod !== "oxxo" && data.paymentMethod !== "spei")) {
        return {
          subject: `Cómo pagar el pedido ${data.number}`,
          text: `${hello}\n\nTu pedido ${data.number} es por ${total}.\n\n${data.manualInstructions || "Te escribimos por WhatsApp con los datos para pagar."}\n\nEmpezamos a imprimir al confirmar el pago.${footer}`,
        };
      }
      const method = data.payment?.method === "spei" || data.payment?.method === "clabe" ? "transferencia SPEI" : "OXXO";
      const until = data.payment?.expiresAt ? ` antes del ${deadline.format(new Date(data.payment.expiresAt))}` : "";
      return {
        subject: `Instrucciones para pagar el pedido ${data.number}`,
        text:
          `${hello}\n\nPara pagar ${total} por ${method}${until}:\n` +
          (data.payment?.reference ? `\nReferencia: ${data.payment.reference}` : "") +
          (data.payment?.ticketUrl ? `\nFicha con las instrucciones: ${data.payment.ticketUrl}` : "") +
          `\n\nEl pago puede tardar hasta 2 horas hábiles en confirmarse. Al confirmarse empezamos a imprimir.${footer}`,
      };
    }
    case "payment_confirmed":
      return {
        subject: `Pago confirmado del pedido ${data.number}`,
        text: `${hello}\n\nConfirmamos tu pago de ${total}. Tu pedido ya está en la cola del taller.\n\n${itemLines(data)}${footer}`,
      };
    case "printing":
      return {
        subject: `Tu pedido ${data.number} se está imprimiendo`,
        text: `${hello}\n\nTu pedido ${data.number} ya está en la impresora.${footer}`,
      };
    case "ready":
      return data.shippingMethod === "pickup"
        ? {
            subject: `Tu pedido ${data.number} está listo para recoger`,
            text: `${hello}\n\nTu pedido ${data.number} está listo. ${data.pickupDetails}\nTrae el número de pedido.${footer}`,
          }
        : {
            subject: `Tu pedido ${data.number} está listo`,
            text: `${hello}\n\nTu pedido ${data.number} está listo y sale en el próximo envío.${footer}`,
          };
    case "shipped":
      return {
        subject: `Enviamos tu pedido ${data.number}`,
        text: `${hello}\n\nEnviamos tu pedido ${data.number}.${data.trackingCode ? `\nGuía: ${data.trackingCode}` : ""}${footer}`,
      };
    case "delivered":
      return {
        subject: `Entregamos tu pedido ${data.number}`,
        text: `${hello}\n\nTu pedido ${data.number} aparece como entregado. Si algo no llegó bien, responde a este correo.${footer}`,
      };
    case "picked_up":
      return {
        subject: `Gracias por recoger tu pedido ${data.number}`,
        text: `${hello}\n\nRegistramos que recogiste tu pedido ${data.number}. Gracias por tu compra.${footer}`,
      };
    case "expired":
      return {
        subject: `Venció el plazo de pago del pedido ${data.number}`,
        text: `${hello}\n\nNo recibimos el pago del pedido ${data.number} a tiempo y lo cancelamos. Si todavía lo quieres, haz un pedido nuevo.${footer}`,
      };
    case "cancelled":
      return {
        subject: `Cancelamos tu pedido ${data.number}`,
        text: `${hello}\n\nCancelamos tu pedido ${data.number}. Si ya habías pagado, te escribimos para devolverte el dinero.${footer}`,
      };
  }
}
