/**
 * CSP y cabeceras de seguridad (spec §13). Con cacheComponents las páginas tienen un shell prerenderado,
 * así que no se usan nonces (incompatibles con PPR): `script-src` permite 'unsafe-inline' para los
 * scripts de arranque de Next y se restringe todo lo demás por origen. Ver docs/decisiones/0004-csp.md.
 */

const mercadoPago = [
  "https://*.mercadopago.com",
  "https://*.mercadopago.com.mx",
  "https://*.mercadolibre.com",
  "https://*.mlstatic.com",
];
const sentry = ["https://*.ingest.sentry.io", "https://*.ingest.us.sentry.io"];

export type CspOptions = { supabaseUrl?: string; isDev: boolean };

function origin(url: string | undefined) {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function buildCsp({ supabaseUrl, isDev }: CspOptions) {
  const supabase = origin(supabaseUrl);
  const supabaseWs = supabase ? supabase.replace(/^http/, "ws") : null;
  const list = (...values: (string | null | false)[]) => values.filter(Boolean).join(" ");

  const directives: Record<string, string> = {
    "default-src": "'self'",
    // 'wasm-unsafe-eval' permite decodificadores WebAssembly de mallas (Draco/meshopt/manifold) sin abrir eval.
    "script-src": list(
      "'self'",
      "'unsafe-inline'",
      "'wasm-unsafe-eval'",
      isDev && "'unsafe-eval'",
      "https://sdk.mercadopago.com",
      ...mercadoPago,
    ),
    "style-src": "'self' 'unsafe-inline'",
    "img-src": list(
      "'self'",
      "data:",
      "blob:",
      supabase,
      "https://makerworld.bblmw.com",
      ...mercadoPago,
    ),
    "media-src": list("'self'", "blob:", supabase),
    "font-src": "'self' data:",
    "connect-src": list("'self'", supabase, supabaseWs, isDev && "ws:", ...mercadoPago, ...sentry),
    "frame-src": list("'self'", ...mercadoPago),
    "worker-src": "'self' blob:",
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": list("'self'", supabase, "https://accounts.google.com"),
    "frame-ancestors": "'none'",
  };

  const policy = Object.entries(directives).map(([key, value]) => `${key} ${value}`);
  if (!isDev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function securityHeaders(options: CspOptions) {
  const headers = [
    { key: "Content-Security-Policy", value: buildCsp(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(self)",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
  if (!options.isDev) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    });
  }
  return headers;
}
