import { z } from "zod";

/**
 * Colores de la marca Eje Z Craft (docs/decisiones/0007-sistema-de-diseno.md). Marino, naranja y crema salen del
 * logotipo. Los colores de producto salen de `filaments`.
 * `apps/web/app/globals.css` debe declarar los mismos valores; `globals.test.ts` lo comprueba.
 */
export const colors = {
  marino: "#0B1B35",
  crema: "#FBECD5",
  naranja: "#FB7503",
  /** Naranja para texto sobre fondo claro: el de marca no alcanza contraste AA ahí. */
  naranjaOscuro: "#A84C06",
  pizarra: "#52607A",
  linea: "#DDCBAF",
  blanco: "#FFFFFF",
} as const;

export const colorHexSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export type ColorToken = keyof typeof colors;

/** Modular scale 1.25, in pixels. Body copy is 17px on mobile and 18px on desktop. */
export const typeScalePx = [14, 17.5, 22, 27, 34, 43, 54] as const;
