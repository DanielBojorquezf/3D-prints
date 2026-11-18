import type { Metadata } from "next";
import { Suspense } from "react";

import { CatalogFallback, CatalogView, readCatalogSearch } from "@/components/store/catalog-view";

export const metadata: Metadata = {
  title: "Catálogo · Impresiones",
  description: "Llaveros, adornos, cortadores y regalos impresos en 3D bajo pedido en México.",
};

export default function CatalogPage({ searchParams }: PageProps<"/catalogo">) {
  return (
    <Suspense fallback={<CatalogFallback />}>
      {searchParams.then((params) => (
        <CatalogView search={readCatalogSearch(params)} />
      ))}
    </Suspense>
  );
}
