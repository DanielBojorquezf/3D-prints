import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { amountToCents, buildOrderRequest, centsToAmount, mapPaymentStatus, rejectionMessage, verifyWebhookSignature } from "./mercadopago-core";

const secret = "secreto-de-prueba";

function sign(dataId: string, requestId: string, ts: string) {
  const v1 = createHmac("sha256", secret).update(`id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`).digest("hex");
  return `ts=${ts},v1=${v1}`;
}

describe("verifyWebhookSignature", () => {
  const ts = "1763400000";
  const base = { xRequestId: "req-1", dataId: "ORD01ABC", secret };

  it("acepta una firma válida (con el id en minúsculas)", () => {
    expect(verifyWebhookSignature({ ...base, xSignature: sign("ORD01ABC", "req-1", ts) })).toBe(true);
  });

  it("rechaza si cambia el id, el request-id o el secreto", () => {
    const signature = sign("ORD01ABC", "req-1", ts);
    expect(verifyWebhookSignature({ ...base, dataId: "ORD01ABD", xSignature: signature })).toBe(false);
    expect(verifyWebhookSignature({ ...base, xRequestId: "req-2", xSignature: signature })).toBe(false);
    expect(verifyWebhookSignature({ ...base, secret: "otro", xSignature: signature })).toBe(false);
  });

  it("rechaza encabezados vacíos o mal formados", () => {
    expect(verifyWebhookSignature({ ...base, xSignature: null })).toBe(false);
    expect(verifyWebhookSignature({ ...base, xSignature: "v1=abc" })).toBe(false);
    expect(verifyWebhookSignature({ ...base, xSignature: `ts=${ts},v1=zz` })).toBe(false);
    expect(verifyWebhookSignature({ ...base, secret: "", xSignature: sign("ORD01ABC", "req-1", ts) })).toBe(false);
  });

  it("rechaza avisos viejos cuando hay tolerancia", () => {
    const signature = sign("ORD01ABC", "req-1", ts);
    const now = Number(ts) * 1000;
    expect(verifyWebhookSignature({ ...base, xSignature: signature, nowMs: now + 60_000, toleranceMs: 300_000 })).toBe(true);
    expect(verifyWebhookSignature({ ...base, xSignature: signature, nowMs: now + 3_600_000, toleranceMs: 300_000 })).toBe(false);
  });
});

describe("mapPaymentStatus", () => {
  it.each([
    ["processed", "", "approved"],
    ["accredited", "", "approved"],
    ["action_required", "waiting_payment", "pending"],
    ["processing", "", "in_process"],
    ["failed", "cc_rejected_insufficient_amount", "rejected"],
    ["canceled", "", "cancelled"],
    ["action_required", "expired", "expired"],
    ["refunded", "", "refunded"],
    ["algo_nuevo", "", "pending"],
  ])("%s / %s → %s", (status, detail, expected) => {
    expect(mapPaymentStatus(status, detail)).toBe(expected);
  });
});

describe("montos", () => {
  it("convierte sin errores de coma flotante", () => {
    expect(amountToCents("50.00")).toBe(5000);
    expect(amountToCents("0.29")).toBe(29);
    expect(amountToCents("1234.5")).toBe(123450);
    expect(amountToCents(undefined)).toBe(0);
    expect(centsToAmount(24900)).toBe("249.00");
  });
});

describe("buildOrderRequest", () => {
  const order = { id: "7c3e3d1a-0000-4000-8000-000000000001", number: "IMP-000001", totalCents: 24900, email: "ana@correo.com", name: "Ana López Pérez" };

  it("OXXO: ticket con 3 días de vigencia y monto del servidor", () => {
    const body = buildOrderRequest(order, "oxxo");
    expect(body.total_amount).toBe("249.00");
    expect(body.external_reference).toBe(order.id);
    expect(body.transactions.payments[0]).toMatchObject({ amount: "249.00", expiration_time: "P3D", payment_method: { id: "oxxo", type: "ticket" } });
    expect(body.payer).toMatchObject({ email: "ana@correo.com", first_name: "Ana", last_name: "López Pérez" });
  });

  it("SPEI: CLABE por transferencia", () => {
    expect(buildOrderRequest(order, "spei").transactions.payments[0]?.payment_method).toEqual({ id: "clabe", type: "bank_transfer" });
  });

  it("tarjeta: token y meses sin vencimiento", () => {
    const payment = buildOrderRequest(order, "card", { token: "tok", paymentMethodId: "visa", paymentTypeId: "debit_card", installments: 1 })
      .transactions.payments[0];
    expect(payment).toMatchObject({ payment_method: { id: "visa", type: "debit_card", token: "tok", installments: 1 } });
    expect(payment).not.toHaveProperty("expiration_time");
  });
});

describe("rejectionMessage", () => {
  it("explica el motivo y qué hacer", () => {
    expect(rejectionMessage("cc_rejected_insufficient_amount")).toContain("fondos");
    expect(rejectionMessage("cc_rejected_bad_filled_security_code")).toContain("código de seguridad");
    expect(rejectionMessage(undefined)).toContain("Prueba con otra tarjeta");
  });
});
