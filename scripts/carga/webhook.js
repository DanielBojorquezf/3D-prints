// Prueba de carga del webhook de Mercado Pago (k6).
// Uso: k6 run -e BASE_URL=https://staging.ejemplo.mx -e MP_WEBHOOK_SECRET=... scripts/carga/webhook.js
// Manda avisos firmados de un tópico que el webhook ignora (no llama a la API de Mercado Pago)
// y avisos con firma inválida, que deben responder 401 sin tocar la base.
import crypto from "k6/crypto";
import http from "k6/http";
import { check } from "k6";

const base = (__ENV.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const secret = __ENV.MP_WEBHOOK_SECRET;
if (!secret)
  throw new Error(
    "Falta MP_WEBHOOK_SECRET: usa el mismo valor que MERCADOPAGO_WEBHOOK_SECRET del servidor.",
  );

export const options = {
  scenarios: {
    avisos: {
      executor: "constant-arrival-rate",
      rate: Number(__ENV.RATE || 50),
      timeUnit: "1s",
      duration: "1m",
      preAllocatedVUs: 50,
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{kind:firmado}": ["p(95)<500"],
    "http_req_duration{kind:invalido}": ["p(95)<300"],
  },
};

export default function () {
  const dataId = `carga${__VU}x${__ITER}`;
  const requestId = `carga-${__VU}-${__ITER}-${Date.now()}`;
  const ts = String(Date.now());
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const signature = crypto.hmac("sha256", secret, manifest, "hex");
  const url = `${base}/api/webhooks/mercadopago?data.id=${dataId}&type=payment`;
  const body = JSON.stringify({ type: "payment", action: "payment.updated", data: { id: dataId } });

  const signed = http.post(url, body, {
    headers: {
      "content-type": "application/json",
      "x-request-id": requestId,
      "x-signature": `ts=${ts},v1=${signature}`,
    },
    tags: { kind: "firmado" },
  });
  check(signed, { "aviso firmado responde 200": (r) => r.status === 200 });

  const invalid = http.post(url, body, {
    headers: {
      "content-type": "application/json",
      "x-request-id": requestId,
      "x-signature": `ts=${ts},v1=${"0".repeat(64)}`,
    },
    tags: { kind: "invalido" },
    responseCallback: http.expectedStatuses(401),
  });
  check(invalid, { "firma inválida responde 401": (r) => r.status === 401 });
}
