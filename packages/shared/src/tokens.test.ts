import { describe, expect, it } from "vitest";
import { colorHexSchema, colors, typeScalePx } from "./tokens";

describe("design tokens", () => {
  it("uses the six colors from the spec", () => {
    expect(colors).toEqual({
      placa: "#EEF1F4",
      grafito: "#1F2733",
      acero: "#5E6A78",
      linea: "#CDD5DD",
      cobalto: "#2443D6",
      blanco: "#FFFFFF",
    });
  });

  it("accepts every token as a hex color", () => {
    for (const hex of Object.values(colors)) {
      expect(colorHexSchema.parse(hex)).toBe(hex);
    }
  });

  it("keeps the 1.25 type scale", () => {
    expect(typeScalePx).toEqual([14, 17.5, 22, 27, 34, 43, 54]);
  });
});
