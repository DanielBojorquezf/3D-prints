import type { Metadata } from "next";
import { Suspense } from "react";

import { CatalogFallback, CatalogView, readCatalogSearch } from "@/components/store/catalog-view";
import { getCategories } from "@/lib/store/data";

export async function generateMetadata({ params }: PageProps<"/catalogo/[categoria]">): Promise<Metadata> {
  const { categoria } = await params;
  const category = (await getCategories()).find((item) => item.slug === categoria);
  return { title: `${category?.name ?? "Catálogo"} · Impresiones` };
}

export default function CategoryPage({ params, searchParams }: PageProps<"/catalogo/[categoria]">) {
  return (
    <Suspense fallback={<CatalogFallback />}>
      {Promise.all([params, searchParams]).then(([{ categoria }, search]) => (
        <CatalogView categorySlug={categoria} search={readCatalogSearch(search)} />
      ))}
    </Suspense>
  );
}
