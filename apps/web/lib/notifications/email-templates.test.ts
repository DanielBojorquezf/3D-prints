import { orderEvents } from "@impresiones/shared";
import { describe, expect, it } from "vitest";

import { buildOrderEmail, type OrderEmailData } from "./email-templates";

const data: OrderEmailData = {
  number: "IMP-000042",
  customerName: "Ana",
  totalCents: 24900,
  trackingUrl: "https://impresiones.mx/pedido/IMP-000042?t=abc",
  shippingMethod: "pickup",
  trackingCode: null,
  items: [{ productName: "Llavero con nombre", variantName: "1 color", qty: 2, params: { text: "Ana", colorName: "Rojo" } }],
  payment: null,
  pickupDetails: "Recoge de lunes a viernes de 10 a 18 h.",
};

describe("buildOrderEmail", () => {
  it.each(orderEvents)("%s lleva el número de pedido y el enlace de seguimiento", (event) => {
    const email = buildOrderEmail(event, data);
    expect(email.subject).toContain("IMP-000042");
    expect(email.text).toContain(data.trackingUrl);
  });

  it("incluye la personalización como dato, no como instrucción", () => {
    expect(buildOrderEmail("order_received", data).text).toContain("2 × Llavero con nombre (1 color · «Ana» · Rojo)");
  });

  it("da la referencia de OXXO", () => {
    const email = buildOrderEmail("payment_instructions", {
      ...data,
      paymentMethod: "oxxo",
      payment: { method: "oxxo", ticketUrl: "https://mp/ficha", reference: "9876", expiresAt: "2026-11-20T18:00:00Z" },
    });
    expect(email.text).toContain("OXXO");
    expect(email.text).toContain("Referencia: 9876");
    expect(email.text).toContain("https://mp/ficha");
  });

  it("usa las instrucciones del taller para el pago manual", () => {
    const email = buildOrderEmail("payment_instructions", { ...data, paymentMethod: "manual", manualInstructions: "Paga al recoger." });
    expect(email.text).toContain("Paga al recoger.");
    expect(email.text).not.toContain("OXXO");
  });

  it("avisa con la dirección del taller cuando está listo para recoger", () => {
    expect(buildOrderEmail("ready", data).text).toContain(data.pickupDetails);
    expect(buildOrderEmail("shipped", { ...data, shippingMethod: "parcel", trackingCode: "DHL123" }).text).toContain("Guía: DHL123");
  });
});
