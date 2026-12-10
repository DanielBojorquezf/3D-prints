import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogFallback } from "@/components/store/catalog-view";
import { ProductGrid } from "@/components/store/product-card";
import { getCustomerColors } from "@/lib/store/availability";
import { getCollections, getStoreContent, getStoreProducts } from "@/lib/store/data";

export async function generateMetadata({ params }: PageProps<"/temporada/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const collection = (await getCollections()).find((item) => item.slug === slug);
  return {
    title: `${collection?.name ?? "Temporada"}`,
    description: collection?.description,
    alternates: { canonical: `/temporada/${slug}` },
  };
}

const dateFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" });

async function Season({ slug }: { slug: string }) {
  const [collections, products, content] = await Promise.all([getCollections(), getStoreProducts(), getStoreContent()]);
  const collection = collections.find((item) => item.slug === slug);
  if (!collection) notFound();
  const items = collection.productIds
    .map((id) => products.find((product) => product.id === id))
    .filter((product) => product !== undefined);
  const swatches = await getCustomerColors(content.blocks.hero.colors);
  const ends = collection.endsAt ? dateFormat.format(new Date(collection.endsAt)) : null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <div className="grid overflow-hidden rounded-panel bg-marino text-crema md:grid-cols-[1fr_1.3fr]">
        <div className="relative z-10 order-2 flex flex-col justify-center gap-4 p-6 md:order-1 md:p-10">
          <h1 className="display text-[clamp(2.5rem,6vw,4.5rem)]">{collection.name}</h1>
          <p className="max-w-[48ch] text-lg text-crema-2">{collection.description}</p>
          <p className="text-sm text-crema-2">
            {items.length === 1 ? "1 producto" : `${items.length} productos`}
            {ends ? ` · Disponible hasta el ${ends}` : null}
          </p>
        </div>
        {collection.heroImage ? (
          <div className="relative order-1 aspect-[16/9] md:order-2 md:aspect-auto md:min-h-[320px]">
            <Image
              src={collection.heroImage}
              alt=""
              fill
              priority
              sizes="(min-width: 768px) 60vw, 100vw"
              className="object-cover"
              unoptimized={collection.heroImage.endsWith(".svg")}
            />
            {/* Mismo fundido que el banner de la portada: la foto entra al marino sin corte. */}
            <span className="absolute inset-0 bg-gradient-to-t from-marino to-transparent to-35% md:bg-gradient-to-r md:to-40%" />
          </div>
        ) : null}
      </div>
      <ProductGrid
        products={items}
        swatches={swatches}
        asymmetric
        emptyTitle="Esta temporada aún no tiene productos."
        emptyBody="Mientras tanto, revisa lo que ya está listo en el catálogo."
      />
      <p className="mt-12 text-sm text-pizarra">
        ¿Buscas otra cosa?{" "}
        <Link href="/catalogo" className="text-marino underline underline-offset-4">
          Ver todo el catálogo
        </Link>
      </p>
    </div>
  );
}

export default function SeasonPage({ params }: PageProps<"/temporada/[slug]">) {
  return (
    <Suspense fallback={<CatalogFallback />}>
      {params.then(({ slug }) => (
        <Season slug={slug} />
      ))}
    </Suspense>
  );
}
