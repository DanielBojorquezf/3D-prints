import { legalSlugs } from "@impresiones/shared";
import type { MetadataRoute } from "next";

import { adminFeatures } from "@/lib/admin/features";
import { getPublishedBlog } from "@/lib/store/blog";
import { getCategories, getCollections, getStoreProducts } from "@/lib/store/data";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, collections, blog] = await Promise.all([
    getStoreProducts(),
    getCategories(),
    getCollections(),
    adminFeatures.blog ? getPublishedBlog() : Promise.resolve(null),
  ]);
  const paths = [
    { path: "/", priority: 1 },
    { path: "/catalogo", priority: 0.9 },
    { path: "/pedidos-especiales", priority: 0.6 },
    ...(blog
      ? [
          { path: "/blog", priority: 0.6 },
          ...blog.posts.map((post) => ({ path: `/blog/${post.slug}`, priority: 0.5 })),
        ]
      : []),
    ...categories.map((category) => ({ path: `/catalogo/${category.slug}`, priority: 0.7 })),
    ...collections.map((collection) => ({ path: `/temporada/${collection.slug}`, priority: 0.7 })),
    ...products.map((product) => ({ path: `/p/${product.slug}`, priority: 0.8 })),
    ...Object.keys(legalSlugs).map((slug) => ({ path: `/legal/${slug}`, priority: 0.2 })),
  ];
  return paths.map(({ path, priority }) => ({ url: new URL(path, base).toString(), priority }));
}
