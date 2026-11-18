import { describe, expect, it } from "vitest";

import { buildCsp, securityHeaders } from "./csp";

function directive(csp: string, name: string) {
  return csp
    .split("; ")
    .find((part) => part.startsWith(`${name} `))
    ?.slice(name.length + 1);
}

describe("buildCsp", () => {
  const prod = buildCsp({ supabaseUrl: "https://abc.supabase.co", isDev: false });
  const dev = buildCsp({ supabaseUrl: "http://127.0.0.1:55321", isDev: true });

  it("permite Supabase por HTTP y Realtime por WebSocket", () => {
    expect(directive(prod, "connect-src")).toContain("https://abc.supabase.co");
    expect(directive(prod, "connect-src")).toContain("wss://abc.supabase.co");
    expect(directive(dev, "connect-src")).toContain("ws://127.0.0.1:55321");
  });

  it("solo usa unsafe-eval en desarrollo", () => {
    expect(directive(prod, "script-src")).not.toContain("'unsafe-eval'");
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
  });

  it("permite el SDK y los iframes de Mercado Pago", () => {
    expect(directive(prod, "script-src")).toContain("https://sdk.mercadopago.com");
    expect(directive(prod, "frame-src")).toContain("https://*.mercadopago.com");
  });

  it("permite imágenes de MakerWorld y Supabase", () => {
    expect(directive(prod, "img-src")).toContain("https://makerworld.bblmw.com");
    expect(directive(prod, "img-src")).toContain("https://abc.supabase.co");
  });

  it("bloquea objetos, marcos ajenos y cambia a HTTPS solo en producción", () => {
    expect(directive(prod, "object-src")).toBe("'none'");
    expect(directive(prod, "frame-ancestors")).toBe("'none'");
    expect(prod).toContain("upgrade-insecure-requests");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });

  it("ignora una URL de Supabase inválida", () => {
    expect(directive(buildCsp({ supabaseUrl: "no es url", isDev: false }), "media-src")).toBe(
      "'self' blob:",
    );
  });
});

describe("securityHeaders", () => {
  it("agrega HSTS solo en producción", () => {
    const keys = (isDev: boolean) => securityHeaders({ isDev }).map((header) => header.key);
    expect(keys(false)).toContain("Strict-Transport-Security");
    expect(keys(true)).not.toContain("Strict-Transport-Security");
  });
});
