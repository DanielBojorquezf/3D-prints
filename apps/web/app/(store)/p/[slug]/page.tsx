import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Customizer } from "@/components/store/customizer";
import { deliveryLabel, ProductImage, ProductGrid } from "@/components/store/product-card";
import { ProductPurchase } from "@/components/store/product-purchase";
import { TimelapseVideo } from "@/components/timelapse/timelapse-video";
import { getCustomerColors, getProductAvailability } from "@/lib/store/availability";
import { getCustomizerOptions } from "@/lib/store/customizer-options";
import { getProductBySlug, getStoreContent, getStoreProducts } from "@/lib/store/data";
import { pieceForSlug } from "@/lib/store/pieces";

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Producto no encontrado" };
  return {
    title: product.seoTitle ? { absolute: product.seoTitle } : product.name,
    description: product.seoDescription ?? product.description.slice(0, 160),
    alternates: { canonical: `/p/${product.slug}` },
  };
}

async function Product({ slug }: { slug: string }) {
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [content, allProducts, availability] = await Promise.all([
    getStoreContent(),
    getStoreProducts(),
    getProductAvailability(product),
  ]);
  const colors = await getCustomerColors(content.blocks.hero.colors, product.variants[0]?.id);
  const preview = pieceForSlug(product.slug) ? await getCustomizerOptions(product.slug, true) : [];
  const related = allProducts
    .filter((item) => item.id !== product.id && item.categorySlug === product.categorySlug)
    .slice(0, 4);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images.map((image) => image.url),
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      sku: variant.sku,
      price: (variant.priceCents / 100).toFixed(2),
      priceCurrency: "MXN",
      availability: availability[variant.id]?.schemaOrg ?? "https://schema.org/InStock",
    })),
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="Ruta" className="text-sm text-pizarra">
        <Link href="/catalogo">Catálogo</Link>
        {product.categorySlug ? (
          <>
            {" / "}
            <Link href={`/catalogo/${product.categorySlug}`}>{product.categoryName}</Link>
          </>
        ) : null}
      </nav>

      {preview.length > 0 ? (
        <div className="mt-6">
          <Customizer
            options={preview}
            colors={colors}
            defaultText={product.variants.find((variant) => variant.defaultText)?.defaultText || content.blocks.hero.default_text}
            stageClassName="h-[52vh] min-h-[320px]"
            heading={
              <>
                <h1 className="display text-4xl">{product.name}</h1>
                <p className="max-w-[48ch] text-pizarra">{product.description}</p>
              </>
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-10 lg:grid-cols-[1.25fr_1fr]">
          <div className="grid grid-cols-2 gap-3">
            {product.images.length > 0 ? (
              product.images.map((image, index) =>
                image.kind === "timelapse" ? (
                  <TimelapseVideo key={image.url} url={image.url} alt={image.alt} className="col-span-2 aspect-video" />
                ) : (
                <div
                  key={image.url}
                  className={`relative overflow-hidden rounded-photo border border-linea bg-blanco ${
                    index === 0 ? "col-span-2 aspect-[4/5] sm:aspect-square" : "aspect-square"
                  }`}
                >
                  <ProductImage
                    url={image.url}
                    alt={image.alt}
                    sizes={index === 0 ? "(min-width: 1024px) 640px, 100vw" : "(min-width: 1024px) 320px, 50vw"}
                    priority={index === 0}
                  />
                </div>
                ),
              )
            ) : (
              <div className="col-span-2 aspect-[4/5] rounded-photo border border-linea bg-blanco" />
            )}
          </div>
          <div className="flex flex-col gap-5 self-start lg:sticky lg:top-24">
            <div className="flex flex-wrap gap-2 text-sm font-semibold">
              <span className="rounded-pill bg-blanco px-3 py-1.5">{deliveryLabel(product)}</span>
              {product.categoryName ? (
                <span className="rounded-pill border border-linea px-3 py-1.5 text-pizarra">
                  {product.categoryName}
                </span>
              ) : null}
            </div>
            <h1 className="display text-[clamp(2.25rem,4vw,3.5rem)] leading-[0.95]">
              {product.name}
            </h1>
            <p className="max-w-[52ch] text-lg text-pizarra">{product.description}</p>
            <ProductPurchase
              slug={product.slug}
              name={product.name}
              leadTimeDays={product.leadTimeDays}
              variants={product.variants}
              availability={availability}
            />
          </div>
        </div>
      )}

      <dl className="mt-12 grid gap-6 border-y border-linea py-8 md:grid-cols-3">
        <div>
          <dt className="font-semibold">Material</dt>
          <dd className="mt-1 text-pizarra">{product.materials || "PLA."}</dd>
        </div>
        <div>
          <dt className="font-semibold">Cuidados</dt>
          <dd className="mt-1 text-pizarra">
            {product.care || "Lejos del sol directo y del calor."}
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Entrega</dt>
          <dd className="mt-1 text-pizarra">
            {product.fulfillment === "stock"
              ? "Listo para enviar."
              : `Lo imprimimos en ${product.leadTimeDays} días. Recoges en el taller o te lo enviamos.`}
          </dd>
        </div>
      </dl>

      {related.length > 0 ? (
        <section className="mt-12">
          <h2 className="display text-3xl">También te puede gustar</h2>
          <ProductGrid products={related} swatches={colors} />
        </section>
      ) : null}
    </div>
  );
}

export default function ProductPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto min-h-[70vh] max-w-6xl px-5 py-12" />}>
      {params.then(({ slug }) => (
        <Product slug={slug} />
      ))}
    </Suspense>
  );
}
