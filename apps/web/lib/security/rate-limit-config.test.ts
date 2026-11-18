import { describe, expect, it } from "vitest";

import { rateLimitKey, rateLimitMessage, rateLimits } from "./rate-limit-config";

describe("rateLimitKey", () => {
  it.each([
    [["1.2.3.4"], "login:1.2.3.4"],
    [["ip", " 1.2.3.4 "], "login:ip:1.2.3.4"],
    [["email", "Nombre@Correo.COM"], "login:email:nombre@correo.com"],
    [["email", "a b@c.com"], "login:email:ab@c.com"],
  ])("normaliza %j", (identity, expected) => {
    expect(rateLimitKey("login", identity)).toBe(expected);
  });

  it("recorta identidades largas", () => {
    expect(rateLimitKey("lead", ["x".repeat(500)])).toHaveLength("lead:".length + 200);
  });
});

describe("rateLimitMessage", () => {
  it("dice cuánto esperar en minutos", () => {
    expect(rateLimitMessage("login")).toBe(
      "Hiciste demasiados intentos de entrar seguidos. Espera 15 minutos e intenta de nuevo.",
    );
  });

  it("todos los límites tienen capacidad y recarga positivas", () => {
    for (const limit of Object.values(rateLimits)) {
      expect(limit.capacity).toBeGreaterThan(0);
      expect(limit.refillSeconds).toBeGreaterThan(0);
    }
  });
});
