import { describe, expect, it } from "vitest";
import { colorHexSchema, colors, typeScalePx } from "./tokens";

/** Contraste WCAG entre dos colores hex. */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map((index) => {
      const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

describe("design tokens", () => {
  it("uses the Eje Z Craft brand colors", () => {
    expect(colors).toEqual({
      marino: "#0B1B35",
      crema: "#FBECD5",
      naranja: "#FB7503",
      naranjaOscuro: "#A84C06",
      pizarra: "#52607A",
      linea: "#DDCBAF",
      blanco: "#FFFFFF",
    });
  });

  it("accepts every token as a hex color", () => {
    for (const hex of Object.values(colors)) {
      expect(colorHexSchema.parse(hex)).toBe(hex);
    }
  });

  it("keeps text pairs at AA contrast (4.5:1)", () => {
    const pairs: [string, string][] = [
      [colors.marino, colors.crema],
      [colors.marino, colors.blanco],
      [colors.pizarra, colors.crema],
      [colors.pizarra, colors.blanco],
      [colors.crema, colors.marino],
      [colors.naranja, colors.marino],
      // Los botones naranjas llevan el texto en marino, nunca en blanco.
      [colors.marino, colors.naranja],
      [colors.naranjaOscuro, colors.crema],
      [colors.naranjaOscuro, colors.blanco],
    ];
    for (const [text, surface] of pairs) {
      expect(contrast(text, surface), `${text} sobre ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("documents why orange is never text on a light surface", () => {
    expect(contrast(colors.naranja, colors.crema)).toBeLessThan(3);
    expect(contrast(colors.blanco, colors.naranja)).toBeLessThan(3);
  });

  it("keeps the 1.25 type scale", () => {
    expect(typeScalePx).toEqual([14, 17.5, 22, 27, 34, 43, 54]);
  });
});
