import "server-only";

import type { CustomizerOption } from "@/components/store/customizer";
import { getProductBySlug } from "@/lib/store/data";
import { pieceForSlug, previewSlugs } from "@/lib/store/pieces";

const shortNames: Record<string, string> = {
  llavero: "Llavero",
  adorno: "Adorno",
  cortador: "Cortador",
};

/** Opciones del personalizador: primero la del hero y luego las demás piezas publicadas con vista 3D. */
export async function getCustomizerOptions(firstSlug: string, onlyFirst = false): Promise<CustomizerOption[]> {
  const slugs = onlyFirst ? [firstSlug] : [firstSlug, ...previewSlugs.filter((slug) => slug !== firstSlug)];
  const products = await Promise.all(slugs.map((slug) => getProductBySlug(slug)));

  return products.flatMap((product) => {
    const piece = product ? pieceForSlug(product.slug) : null;
    if (!product || !piece) return [];
    return [
      {
        piece,
        slug: product.slug,
        name: product.name,
        shortName: shortNames[piece] ?? product.name,
        leadTimeDays: product.leadTimeDays,
        variants: product.variants.map((variant) => ({
          id: variant.id,
          name: variant.name,
          priceCents: variant.priceCents,
          customizable: variant.customizable,
        })),
      },
    ];
  });
}
