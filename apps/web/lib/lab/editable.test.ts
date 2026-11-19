import { describe, expect, it } from "vitest";

import { editableSummary } from "./editable";

describe("editableSummary", () => {
  it("dice qué puede cambiar el cliente y el taller", () => {
    const text = editableSummary({
      parts: [
        { label: "Placa y aro" },
        { label: "Texto" },
      ],
      params: {
        nombre: { label: "Nombre", customer_editable: true },
        largo: { label: "Largo" },
      },
    });
    expect(text).toContain("Nombre (el cliente)");
    expect(text).toContain("color de placa y aro");
    expect(text).toContain("Largo");
  });

  it("avisa cuando no hay manifiesto", () => {
    expect(editableSummary(null)).toContain("Sin plantillizar");
    expect(editableSummary({})).toContain("Bambu Studio");
  });
});
