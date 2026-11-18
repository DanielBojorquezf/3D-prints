import "server-only";

import { imageUrl } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";

import { buildListing, type Listing } from "./listing";

type Row = {
  id: string;
  name: string;
  slug: string;
  description_md: string;
  materials: string;
  care: string;
  lead_time_days: number;
  variants: {
    id: string;
    sku: string;
    name: string;
    price_cents: number;
    customizable: boolean;
    is_active: boolean;
    sort: number;
    model_versions: { models: { attribution_text: string | null; license: string } | null } | null;
  }[];
  product_images: { storage_path: string; kind: string; sort: number }[];
};

export type ExportProduct = {
  productId: string;
  name: string;
  variantName: string;
  listing: Listing;
};

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Productos publicados (las reglas de licencia ya se cumplieron al publicarlos), una fila por variante activa. */
export async function getExportProducts(): Promise<ExportProduct[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      `id, name, slug, description_md, materials, care, lead_time_days,
       variants ( id, sku, name, price_cents, customizable, is_active, sort,
         model_versions ( models ( attribution_text, license ) ) ),
       product_images ( storage_path, kind, sort )`,
    )
    .eq("status", "active")
    .is("archived_at", null)
    .order("name");
  if (error) throw new Error(`No se pudieron leer los productos: ${error.message}`);

  return ((data ?? []) as unknown as Row[]).flatMap((product) => {
    const photos = [...product.product_images]
      .filter((image) => image.kind !== "timelapse")
      .sort((a, b) => a.sort - b.sort)
      .map((image) => imageUrl(image.storage_path));
    const variants = product.variants
      .filter((variant) => variant.is_active)
      .sort((a, b) => a.sort - b.sort);
    return variants.map((variant) => {
      const model = variant.model_versions?.models;
      return {
        productId: product.id,
        name: product.name,
        variantName: variant.name,
        listing: buildListing({
          name: variants.length > 1 ? `${product.name} ${variant.name}` : product.name,
          slug: product.slug,
          description: product.description_md,
          materials: product.materials,
          care: product.care,
          leadTimeDays: product.lead_time_days,
          customizable: variant.customizable,
          priceCents: variant.price_cents,
          sku: variant.sku,
          photoUrls: photos,
          storeUrl: `${siteUrl()}/p/${product.slug}`,
          attribution: model?.license === "cc_by" ? model.attribution_text : null,
        }),
      };
    });
  });
}
