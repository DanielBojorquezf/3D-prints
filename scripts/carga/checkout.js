// Prueba de carga del recorrido de compra hasta el checkout (k6).
// Uso: k6 run -e BASE_URL=https://staging.ejemplo.mx -e SLUG=llavero-con-nombre scripts/carga/checkout.js
// El envío del pedido es una Server Action; se prueba aparte (ver docs/lanzamiento.md).
import http from "k6/http";
import { check, sleep } from "k6";

const base = (__ENV.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const slug = __ENV.SLUG || "";

export const options = {
  scenarios: {
    compra: {
      executor: "ramping-vus",
      stages: [
        { duration: "30s", target: Number(__ENV.VUS || 20) },
        { duration: "1m", target: Number(__ENV.VUS || 20) },
        { duration: "15s", target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{page:catalogo}": ["p(95)<800"],
    "http_req_duration{page:producto}": ["p(95)<1000"],
    "http_req_duration{page:checkout}": ["p(95)<1000"],
  },
};

function get(path, page) {
  const response = http.get(`${base}${path}`, { tags: { page } });
  check(response, { [`${page} responde 200`]: (r) => r.status === 200 });
  return response;
}

export default function () {
  get("/", "inicio");
  sleep(1);
  get("/catalogo", "catalogo");
  sleep(1);
  if (slug) {
    get(`/p/${slug}`, "producto");
    sleep(2);
  }
  get("/carrito", "carrito");
  sleep(1);
  get("/checkout", "checkout");
  sleep(2);
}
