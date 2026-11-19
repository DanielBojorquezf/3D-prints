import { describe, expect, it } from "vitest";

import { studioBasePrompt, studioPrompt } from "./studio-prompt";

describe("studioPrompt", () => {
  it("conserva el encuadre de catálogo y el fondo elegido", () => {
    const prompt = studioPrompt({
      productName: "Llavero con nombre",
      background: "escritorio",
      backgroundNote: "",
      extras: "un poco de luz de ventana",
      pieceText: "Sofía",
      hasReference: true,
    });
    expect(prompt.startsWith(studioBasePrompt)).toBe(true);
    expect(prompt).toContain("pale oak desk");
    expect(prompt).toContain("Sofía");
    expect(prompt).toContain("luz de ventana");
    expect(prompt).toContain("attached photo");
  });

  it("pide conservar la forma cuando la referencia es el render del modelo", () => {
    const prompt = studioPrompt({
      productName: "Cactus picadientes",
      background: "estudio",
      backgroundNote: "",
      extras: "",
      pieceText: "",
      hasReference: true,
      referenceKind: "render",
    });
    expect(prompt).toContain("render of the real 3D model");
    expect(prompt).toContain("Do not invent letters");
  });
});
