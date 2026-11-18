import { describe, expect, it } from "vitest";

import {
  buildTemplatePayload,
  MissingTemplateParamError,
  normalizeMexicanPhone,
  toWhatsAppMessage,
  whatsappEvents,
  whatsappTemplates,
} from "./whatsapp-templates";

describe("normalizeMexicanPhone", () => {
  it.each([
    ["55 1234 5678", "+525512345678"],
    ["(33) 1234-5678", "+523312345678"],
    ["+52 55 1234 5678", "+525512345678"],
    ["525512345678", "+525512345678"],
    ["+521 55 1234 5678", "+525512345678"],
    ["0551234567", null],
    ["1234", null],
    ["+1 415 555 0100", null],
    ["", null],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeMexicanPhone(input)).toBe(expected);
  });
});

describe("toWhatsAppMessage", () => {
  const order = {
    number: "IMP-000010",
    customerName: "Ana",
    totalCents: 25000,
    trackingUrl: "https://tienda.mx/pedido/IMP-000010?t=x",
    shippingMethod: "pickup" as const,
    trackingCode: null,
    payment: {
      method: "oxxo",
      ticketUrl: "https://mp.mx/ficha",
      expiresAt: "2026-11-20T06:00:00Z",
    },
    pickupDetails: "Calle 1 #2, Guadalajara",
  };

  it.each([
    ["order_received", "order_received"],
    ["payment_instructions", "payment_instructions"],
    ["payment_confirmed", "payment_confirmed"],
    ["printing", "printing"],
    ["ready", "ready_for_pickup"],
    ["delivered", "delivered"],
    ["picked_up", "delivered"],
    ["expired", null],
    ["cancelled", null],
    ["shipped", null],
  ])("%s -> %s", (event, expected) => {
    expect(toWhatsAppMessage(event, order)?.event ?? null).toBe(expected);
  });

  it("cada mensaje trae todos los parámetros de su plantilla", () => {
    for (const event of [
      "order_received",
      "payment_instructions",
      "payment_confirmed",
      "printing",
      "ready",
      "picked_up",
    ]) {
      const message = toWhatsAppMessage(event, order);
      expect(message).not.toBeNull();
      expect(() =>
        buildTemplatePayload("+525512345678", message!.event, message!.data),
      ).not.toThrow();
    }
    const shipped = toWhatsAppMessage("shipped", {
      ...order,
      shippingMethod: "parcel",
      trackingCode: "GUIA123",
    });
    expect(() =>
      buildTemplatePayload("+525512345678", shipped!.event, shipped!.data),
    ).not.toThrow();
  });

  it("formatea la ficha de OXXO con el nombre del método y la fecha local", () => {
    const message = toWhatsAppMessage("payment_instructions", order);
    expect(message?.data.paymentMethod).toBe("OXXO");
    expect(message?.data.paymentDeadline).toContain("2026");
  });

  it("no avisa 'listo para recoger' si el pedido se envía", () => {
    expect(toWhatsAppMessage("ready", { ...order, shippingMethod: "parcel" })).toBeNull();
  });
});

describe("buildTemplatePayload", () => {
  it("arma una plantilla con parámetros con nombre en snake_case", () => {
    const payload = buildTemplatePayload("+525512345678", "payment_confirmed", {
      orderNumber: "IMP-000123",
      customerName: "Ana",
      trackingUrl: "https://ejemplo.mx/pedido/abc",
    });
    expect(payload).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "525512345678",
      type: "template",
      template: {
        name: "pago_confirmado",
        language: { code: "es_MX" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", parameter_name: "customer_name", text: "Ana" },
              { type: "text", parameter_name: "order_number", text: "IMP-000123" },
              {
                type: "text",
                parameter_name: "tracking_url",
                text: "https://ejemplo.mx/pedido/abc",
              },
            ],
          },
        ],
      },
    });
  });

  it("limpia saltos de línea y espacios repetidos del texto del cliente", () => {
    const payload = buildTemplatePayload("+525512345678", "delivered", {
      orderNumber: "IMP-1",
      customerName: "Ana\n\nMaría    López",
    });
    expect(payload.template.components[0].parameters[0].text).toBe("Ana María López");
  });

  it("falla si falta un parámetro", () => {
    expect(() =>
      buildTemplatePayload("+525512345678", "shipped", {
        orderNumber: "IMP-1",
        customerName: "Ana",
      }),
    ).toThrow(MissingTemplateParamError);
  });

  it("cada evento tiene una plantilla cuyo texto usa todos sus parámetros", () => {
    for (const event of whatsappEvents) {
      const template = whatsappTemplates[event];
      expect(template.name).toMatch(/^[a-z0-9_]+$/);
      for (const param of template.params) {
        const name = param.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
        expect(template.body).toContain(`{{${name}}}`);
      }
    }
  });
});
