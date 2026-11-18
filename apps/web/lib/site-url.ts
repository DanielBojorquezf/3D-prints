/** URL pública del sitio para enlaces en correos y en Mercado Pago. */
export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
