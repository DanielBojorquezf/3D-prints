import { z } from "zod";

/** Colors from spec §5.1. Product colors come from `filaments`, not from here. */
export const colors = {
  placa: "#EEF1F4",
  grafito: "#1F2733",
  acero: "#5E6A78",
  linea: "#CDD5DD",
  cobalto: "#2443D6",
  blanco: "#FFFFFF",
} as const;

export const colorHexSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export type ColorToken = keyof typeof colors;

/** Modular scale 1.25, in pixels. Body copy is 17px on mobile and 18px on desktop. */
export const typeScalePx = [14, 17.5, 22, 27, 34, 43, 54] as const;
