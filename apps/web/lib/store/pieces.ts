import type { PrintPiece } from "@/components/store/print-stage";

/** Productos con vista 3D de ejemplo hasta que el visor cargue el GLB de su versión (F4/F8). */
const pieceBySlug: Record<string, PrintPiece> = {
  "llavero-con-nombre": "llavero",
  "adorno-navideno-con-nombre": "adorno",
  "cortador-de-galletas-estrella": "cortador",
};

export function pieceForSlug(slug: string): PrintPiece | null {
  return pieceBySlug[slug] ?? null;
}

export const previewSlugs = Object.keys(pieceBySlug);
