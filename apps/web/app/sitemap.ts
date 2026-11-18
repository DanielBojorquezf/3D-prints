import { legalSlugs } from "@impresiones/shared";
import type { MetadataRoute } from "next";

import { getCategories, getCollections, getStoreProducts } from "@/lib/store/data";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, collections] = await Promise.all([
    getStoreProducts(),
    getCategories(),
    getCollections(),
  ]);
  const paths = [
    { path: "/", priority: 1 },
    { path: "/catalogo", priority: 0.9 },
    { path: "/pedidos-especiales", priority: 0.6 },
    ...categories.map((category) => ({ path: `/catalogo/${category.slug}`, priority: 0.7 })),
    ...collections.map((collection) => ({ path: `/temporada/${collection.slug}`, priority: 0.7 })),
    ...products.map((product) => ({ path: `/p/${product.slug}`, priority: 0.8 })),
    ...Object.keys(legalSlugs).map((slug) => ({ path: `/legal/${slug}`, priority: 0.2 })),
  ];
  return paths.map(({ path, priority }) => ({ url: new URL(path, base).toString(), priority }));
}
