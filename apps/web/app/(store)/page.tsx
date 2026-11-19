import { legalSections, type ContentSection } from "@impresiones/shared";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { NozzleAnimation, PartIllustration, Spool, StepIllustration } from "@/components/store/illustrations";
import { LazyVideo } from "@/components/store/lazy-video";
import { LeadForm } from "@/components/store/lead-form";
import { ProductCard, ProductImage } from "@/components/store/product-card";
import { getCustomerColors } from "@/lib/store/availability";
import { shopName } from "@/lib/store/brand";
import {
  getActiveSeason,
  getStoreContent,
  getStoreProducts,
  getTimelapses,
  type StoreContent,
} from "@/lib/store/data";

const notHome = new Set<ContentSection>(["announcement", "footer", ...legalSections]);

export default function HomePage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[80vh] max-w-7xl px-5 py-14" />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const content = await getStoreContent();
  const sections = content.order.filter((section) => content.visible[section] && !notHome.has(section));

  return (
    <>
      {sections.map((section) => (
        <HomeSection key={section} section={section} content={content} />
      ))}
    </>
  );
}

function SectionHeader({
  title,
  body,
  link,
  id,
}: {
  title: string;
  body?: string;
  link?: { href: string; label: string };
  id: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-[40ch]">
        <h2 id={id} className="display text-[clamp(2.1rem,4.4vw,3.375rem)]">
          {title}
        </h2>
        {body ? <p className="mt-3 max-w-[56ch] text-hueso-2">{body}</p> : null}
      </div>
      {link ? (
        <Link href={link.href} className="inline-flex h-11 items-center rounded-pill border border-current px-5 font-semibold hover:bg-hueso hover:text-carbon">
          {link.label}
        </Link>
      ) : null}
    </div>
  );
}

async function HomeSection({ section, content }: { section: ContentSection; content: StoreContent }) {
  const blocks = content.blocks;
  const swatches = await getCustomerColors(blocks.hero.colors);

  switch (section) {
    case "hero": {
      const hero = blocks.hero;

      return (
        <section className="relative flex min-h-[calc(100svh-7.25rem)] flex-col overflow-hidden bg-carbon text-hueso">
          <Link
            href="/p/adorno-navideno-con-nombre"
            aria-label="Esfera con nombre"
            className="relative block h-[48vh] w-full lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[58%]"
          >
            <Image
              src="/catalogo/adorno-navideno.jpg"
              alt=""
              fill
              priority
              sizes="(min-width: 1024px) 58vw, 100vw"
              className="object-cover object-[center_30%]"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-carbon via-carbon/25 to-transparent lg:bg-gradient-to-r lg:from-carbon lg:via-carbon/50 lg:to-transparent" />
          </Link>
          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-5 pb-10 lg:justify-center lg:pb-16">
            <div className="max-w-xl lg:max-w-[34rem]">
              <p className="display text-[clamp(1.35rem,2vw,1.75rem)]">{shopName}</p>
              <h1 className="display mt-4 max-w-[14ch] text-[clamp(2.6rem,5vw,4.5rem)] leading-[0.98]">{hero.title}</h1>
              {hero.subtitle ? <p className="mt-5 max-w-[36ch] text-lg text-hueso-2">{hero.subtitle}</p> : null}
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/catalogo" className="inline-flex h-12 items-center rounded-pill bg-rojo px-6 font-semibold text-hueso hover:bg-rojo-vivo">
                  Ver el catálogo
                </Link>
                <Link href="/#taller" className="inline-flex h-12 items-center rounded-pill border border-hueso-2 px-6 font-semibold text-hueso hover:border-hueso">
                  Conocer el taller
                </Link>
              </div>
            </div>
          </div>
          {hero.facts.length > 0 ? (
            <ul className="relative z-10 grid gap-x-8 gap-y-3 border-t border-white/10 px-5 py-5 text-sm text-hueso-2 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
              {hero.facts.map((fact) => (
                <li key={fact.value}>
                  <span className="font-semibold text-hueso">{fact.value}</span> {fact.label}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      );
    }

    case "season": {
      const [season, products] = await Promise.all([
        getActiveSeason(blocks.season.collection_slug),
        getStoreProducts(),
      ]);
      if (!season) return null;
      const items = season.productIds
        .map((id) => products.find((product) => product.id === id))
        .filter((product) => product !== undefined)
        .slice(0, 5);
      if (items.length === 0) return null;
      const [feature, ...rest] = items;
      if (!feature) return null;

      return (
        <section id="temporada" aria-labelledby="temporada-titulo" className="overflow-hidden bg-hueso text-carbon">
          <div className="relative">
            <div className="relative h-[46vh] w-full lg:absolute lg:inset-y-0 lg:right-0 lg:h-full lg:w-[56%]">
              {season.heroImage ? (
                <ProductImage
                  url={season.heroImage}
                  alt=""
                  sizes="(min-width: 1024px) 56vw, 100vw"
                  className="object-cover object-center"
                />
              ) : feature.image ? (
                <ProductImage url={feature.image.url} alt="" sizes="(min-width: 1024px) 56vw, 100vw" className="object-cover" />
              ) : null}
              <span className="absolute inset-0 bg-gradient-to-t from-hueso via-hueso/30 to-transparent lg:bg-gradient-to-r lg:from-hueso lg:via-hueso/50 lg:to-transparent" />
            </div>
            <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col justify-center px-5 py-12 lg:min-h-[70vh] lg:py-24">
              <div className="max-w-xl">
                <h2 id="temporada-titulo" className="display text-[clamp(2.4rem,5.4vw,4rem)]">
                  {season.name}
                </h2>
                <p className="mt-4 max-w-[36ch] text-lg text-[#4a4540]">{season.description}</p>
                <Link
                  href={`/temporada/${season.slug}`}
                  className="mt-6 inline-flex h-12 items-center rounded-pill bg-rojo px-6 font-semibold text-hueso hover:bg-rojo-vivo"
                >
                  Ver toda la temporada
                </Link>
              </div>
            </div>
          </div>
          <div className="mx-auto max-w-7xl px-5 pb-16 md:pb-24">
            <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
              <li className="col-span-2 lg:row-span-2">
                <ProductCard product={feature} size="feature" swatches={swatches} />
              </li>
              {rest.map((product) => (
                <li key={product.id}>
                  <ProductCard product={product} swatches={swatches} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    }

    case "featured": {
      const featured = (await getStoreProducts()).filter((product) => product.isFeatured).slice(0, 5);
      if (featured.length === 0) return null;
      const [first, ...rest] = featured;
      if (!first) return null;
      return (
        <section id="lo-mas-pedido" aria-labelledby="destacados-titulo" className="bg-carbon text-hueso">
          <div className="mx-auto max-w-7xl px-5 py-16 md:py-24">
          <SectionHeader
            id="destacados-titulo"
            title={blocks.featured.title}
            body={blocks.featured.subtitle}
            link={{ href: "/catalogo", label: "Ver todo el catálogo" }}
          />
          <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-flow-dense lg:grid-cols-4">
            <li className="col-span-2 lg:col-start-3 lg:row-span-2 lg:row-start-1">
              <ProductCard product={first} size="feature" swatches={swatches} />
            </li>
            {rest.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} swatches={swatches} />
              </li>
            ))}
          </ul>
          </div>
        </section>
      );
    }

    case "how":
      return (
        <section aria-labelledby="como-funciona-titulo" className="bg-hueso text-carbon">
          <div className="mx-auto max-w-7xl px-5 py-16 md:py-24">
            <SectionHeader id="como-funciona-titulo" title={blocks.how.title} />
            <ol className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {blocks.how.steps.map((step, index) => (
                <li key={step.title} className="flex flex-col gap-4 border-t-2 border-carbon pt-5">
                  <div className="flex items-start justify-between">
                    <span className="numeric display text-[2.125rem] text-rojo-vivo">{index + 1}</span>
                    <StepIllustration step={index} />
                  </div>
                  <h3 className="text-xl font-semibold">{step.title}</h3>
                  <p className="text-[#4a4540]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      );

    case "workshop": {
      const workshop = blocks.workshop;
      const timelapses = await getTimelapses(1);
      const video = timelapses[0];
      return (
        <section id="taller" aria-labelledby="taller-titulo" className="bg-hueso text-carbon">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:py-24 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center">
            <div>
              <h2 id="taller-titulo" className="display text-[clamp(2.1rem,4.4vw,3.375rem)]">
                {workshop.title}
              </h2>
              {workshop.body ? <p className="mt-4 max-w-[54ch] text-lg text-[#4a4540]">{workshop.body}</p> : null}
              {workshop.facts.length > 0 ? (
                <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8">
                  {workshop.facts.map((fact) => (
                    <div key={fact.value} className="border-t-2 border-carbon pt-4">
                      <dt className="text-xl font-semibold [font-stretch:115%]">{fact.value}</dt>
                      <dd className="mt-1 text-sm text-[#6b645c]">{fact.label}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
            <figure className="overflow-hidden rounded-panel bg-carbon p-6 text-hueso">
              {video ? (
                <LazyVideo src={video.url} label={video.alt} className="aspect-video w-full rounded-photo bg-grafito object-cover" />
              ) : (
                <NozzleAnimation color={swatches[Math.min(2, swatches.length - 1)]?.hex} />
              )}
              <figcaption className="mt-4 text-sm text-hueso-2">
                {video ? video.alt : "Ilustración: la boquilla deposita una capa de 0.2 mm por pasada. Pronto, time-lapses reales del taller."}
              </figcaption>
            </figure>
          </div>
          <div className="border-t border-[#cfc6b8]">
            <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <div>
                <h3 className="text-xl font-semibold">Materiales</h3>
                <ul className="mt-4 flex flex-col gap-4">
                  {workshop.materials.map((material) => (
                    <li key={material.name}>
                      <p className="font-semibold">{material.name}</p>
                      <p className="text-[#4a4540]">{material.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xl font-semibold">Colores cargados en el taller</h3>
                <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-4">
                  {swatches.map((swatch) => (
                    <li key={swatch.hex} className="flex items-center gap-3">
                      <Spool hex={swatch.hex} />
                      <span>{swatch.name}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm text-[#6b645c]">Hasta 4 colores en una sola pieza, uno por ranura del AMS.</p>
              </div>
            </div>
          </div>
        </section>
      );
    }

    case "special_orders": {
      const special = blocks.special_orders;
      return (
        <section id="pedidos" aria-labelledby="pedidos-titulo" className="border-t border-carbon-3 bg-carbon text-hueso">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <SectionHeader id="pedidos-titulo" title={special.title} body={special.body} />
              {special.examples.length > 0 ? (
                <ul className="mt-10 grid gap-6 sm:grid-cols-2">
                  {special.examples.map((example, index) => (
                    <li key={example.title} className="flex gap-4">
                      <PartIllustration index={index} />
                      <div>
                        <p className="font-semibold">{example.title}</p>
                        <p className="text-sm text-hueso-2">{example.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-8 text-sm text-hueso-2">
                Tamaño máximo por pieza: 25.6 × 25.6 × 25.6 cm. No imprimimos personajes ni logos sin permiso de su dueño.
              </p>
            </div>
            <LeadForm />
          </div>
        </section>
      );
    }

    case "faq":
      if (blocks.faq.items.length === 0) return null;
      return (
        <section aria-labelledby="faq-titulo" className="bg-carbon-2 text-hueso">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <SectionHeader id="faq-titulo" title={blocks.faq.title} />
            <div className="divide-y divide-carbon-3 border-y border-carbon-3">
              {blocks.faq.items.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-pill bg-carbon-2 text-xl text-hueso transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-[62ch] text-hueso-2">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      );

    default:
      return null;
  }
}
