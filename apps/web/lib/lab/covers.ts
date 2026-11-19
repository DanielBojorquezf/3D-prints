import "server-only";

import { imageUrl } from "@/lib/store/data";

export type CoverKind = "catalog" | "render" | "author";

export type ModelCover = { url: string; kind: CoverKind };

type ImageRow = { storage_path: string | null; sort: number | null };
type VariantRow = {
  customizable?: boolean | null;
  products: { product_images?: ImageRow[] | null } | null;
};

export const coverLabel: Record<CoverKind, string> = {
  catalog: "Foto de catálogo",
  render: "Render del taller",
  author: "Foto del autor",
};

export function isCustomizable(manifest: unknown, variants: { customizable?: boolean | null }[]) {
  if (variants.some((variant) => variant.customizable)) return true;
  if (!manifest || typeof manifest !== "object") return false;
  const record = manifest as { text_zones?: unknown; parameters?: unknown };
  if (Array.isArray(record.text_zones) && record.text_zones.length > 0) return true;
  if (!Array.isArray(record.parameters)) return false;
  return record.parameters.some((item) => {
    if (!item || typeof item !== "object" || !("customer_editable" in item)) return false;
    return item.customer_editable === true;
  });
}

/** Primera foto local del producto ligado. Si solo hay una URL externa, también sirve. */
export function catalogPhoto(versions: { variants?: VariantRow[] }[]) {
  const images: { sort: number; path: string }[] = [];
  for (const version of versions) {
    for (const variant of version.variants ?? []) {
      for (const image of variant.products?.product_images ?? []) {
        if (image.storage_path) images.push({ sort: image.sort ?? 0, path: image.storage_path });
      }
    }
  }
  images.sort((a, b) => a.sort - b.sort);
  const chosen = images.find((image) => image.path.startsWith("/")) ?? images[0];
  return chosen ? imageUrl(chosen.path) : null;
}

export function pickCover(options: { catalog: string | null; renderUrl: string | null; authorUrl: string | null }): ModelCover | null {
  if (options.catalog?.startsWith("/")) return { url: options.catalog, kind: "catalog" };
  if (options.renderUrl) return { url: options.renderUrl, kind: "render" };
  if (options.authorUrl) return { url: options.authorUrl, kind: "author" };
  if (options.catalog) return { url: options.catalog, kind: "author" };
  return null;
}
