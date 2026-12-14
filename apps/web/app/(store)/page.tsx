import { legalSections, type ContentSection } from "@impresiones/shared";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { NozzleAnimation, PartIllustration, StepIllustration } from "@/components/store/illustrations";
import { LazyVideo } from "@/components/store/lazy-video";
import { LeadForm } from "@/components/store/lead-form";
import { FeatureGrid, ProductImage } from "@/components/store/product-card";
import { getCustomerColors } from "@/lib/store/availability";
import { shopTagline } from "@/lib/store/brand";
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
      {sections.map((section, index) => (
        <HomeSection key={section} section={section} content={content} first={index === 0} />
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
        {body ? <p className="mt-3 max-w-[56ch] text-crema-2">{body}</p> : null}
      </div>
      {link ? (
        <Link href={link.href} className="inline-flex h-11 items-center rounded-pill border border-current px-5 font-semibold hover:bg-crema hover:text-marino">
          {link.label}
        </Link>
      ) : null}
    </div>
  );
}

/** El lema de marca se parte en dos líneas y el cierre va en naranja, sobre marino. */
function HeroTitle({ title }: { title: string }) {
  const phrase = "otra dimensión.";
  const index = title.toLowerCase().lastIndexOf(phrase);
  const size = "display text-[clamp(2.5rem,5vw,4.5rem)]";
  if (index > 0) {
    return (
      <h1 className={size}>
        {title.slice(0, index).trim()}
        <br />
        <span className="text-naranja">{title.slice(index).trim()}</span>
      </h1>
    );
  }
  return <h1 className={`${size} max-w-[14ch]`}>{title}</h1>;
}

function FaqItem({ question, children }: { question: string; children: React.ReactNode }) {
  return (
    <details className="group py-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
        {question}
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-pill border border-marino-3 text-xl text-crema transition-transform group-open:rotate-45"
        >
          +
        </span>
      </summary>
      <div className="mt-3 max-w-[62ch] text-crema-2">{children}</div>
    </details>
  );
}

async function HomeSection({
  section,
  content,
  first,
}: {
  section: ContentSection;
  content: StoreContent;
  /** La sección que abre la página: si es el hero, la barra de navegación va encima. */
  first: boolean;
}) {
  const blocks = content.blocks;
  const swatches = await getCustomerColors(blocks.hero.colors);

  switch (section) {
    case "hero": {
      const hero = blocks.hero;
      const piece = (await getStoreProducts()).find((product) => product.slug === hero.product_slug);
      const stored = hero.image_url || piece?.image?.url || "/catalogo/adorno-navideno.jpg";
      const photo =
        stored === "/catalogo/hero-colgantes.png" || stored === "/catalogo/hero-arbol.png"
          ? "/catalogo/hero-arbol-b.png"
          : stored;

      // Aviso + hero = una pantalla exacta. Si el hero abre la página, la barra va encima de él.
      return (
        <section
          data-overlay-header={first ? "" : undefined}
          className={`relative isolate flex flex-col overflow-hidden bg-marino text-crema ${
            first ? "min-h-[calc(100svh-var(--aviso-h))]" : "min-h-[calc(100svh-var(--aviso-h)-var(--nav-h))]"
          }`}
        >
          {/* Recorte del árbol: los colgantes quedan grandes a la derecha y el follaje se corta abajo. */}
          <div className="pointer-events-none relative h-[min(48svh,28rem)] w-full lg:absolute lg:top-[14%] lg:right-0 lg:h-[112%] lg:w-[min(54%,42rem)] lg:[mask-image:linear-gradient(to_right,transparent,#000_14%)]">
            <Image
              src={photo}
              alt={hero.image_alt || piece?.image?.alt || ""}
              fill
              priority
              sizes="(min-width: 1024px) 46rem, 100vw"
              className="object-contain object-[center_top] lg:object-[right_top]"
            />
          </div>
          <div
            className={`relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-5 py-10 ${
              first ? "lg:pt-[calc(var(--nav-h)+2.5rem)] lg:pb-16" : "lg:py-16"
            }`}
          >
            <div className="max-w-[38rem]">
              {/* El lema va arriba del titular solo cuando el titular no es el lema mismo. */}
              {hero.title.trim() === shopTagline ? null : (
                <p className="mb-3 font-bold italic text-naranja lg:mb-4 lg:text-lg">{shopTagline}</p>
              )}
              <HeroTitle title={hero.title} />
              {hero.subtitle ? <p className="mt-5 max-w-[36ch] text-lg text-crema-2">{hero.subtitle}</p> : null}
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link href="/catalogo" className="inline-flex h-12 items-center rounded-pill bg-naranja px-7 font-bold text-marino hover:bg-naranja-vivo">
                  Ver el catálogo
                </Link>
                <Link href="/pedidos-especiales" className="font-semibold text-crema underline decoration-crema/70 underline-offset-4 hover:decoration-crema">
                  Pedir una pieza a medida <span aria-hidden>→</span>
                </Link>
              </div>
              <div className="mt-12 border-t border-white/15 pt-5">
                <ul className="flex flex-wrap gap-x-8 gap-y-2 text-sm text-crema-2">
                  <li>Hecho en México</li>
                  <li>Personalizado con tu nombre</li>
                  <li>Precio final sin sorpresas</li>
                </ul>
              </div>
            </div>
          </div>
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
      const feature = items[0];
      if (!feature) return null;

      const banner = season.heroImage ?? feature.image?.url ?? null;

      return (
        <section id="temporada" aria-labelledby="temporada-titulo" className="bg-crema text-marino">
          <div className="mx-auto max-w-7xl px-5 py-14 md:py-20">
            <div className="relative isolate overflow-hidden rounded-panel bg-marino text-crema">
              {banner ? (
                <div className="relative h-56 w-full sm:h-72 lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[62%]">
                  <ProductImage url={banner} alt="" sizes="(min-width: 1024px) 800px, 100vw" className="object-cover" />
                  <span className="absolute inset-0 bg-gradient-to-t from-marino to-transparent to-45% lg:bg-gradient-to-r lg:to-55%" />
                </div>
              ) : null}
              <div className="relative px-6 pb-9 pt-2 sm:px-10 lg:flex lg:min-h-[26rem] lg:max-w-[48%] lg:flex-col lg:justify-center lg:py-14">
                <h2 id="temporada-titulo" className="display text-[clamp(2.5rem,5.4vw,4.25rem)]">
                  {season.name}
                </h2>
                <p className="mt-4 max-w-[34ch] text-lg text-crema-2">{season.description}</p>
                <div>
                  <Link
                    href={`/temporada/${season.slug}`}
                    className="mt-7 inline-flex h-12 items-center rounded-pill bg-naranja px-7 font-bold text-marino hover:bg-naranja-vivo"
                  >
                    Ver toda la temporada
                  </Link>
                </div>
              </div>
            </div>
            <FeatureGrid products={items} swatches={swatches} className="mt-10 md:mt-12" />
          </div>
        </section>
      );
    }

    case "featured": {
      const featured = (await getStoreProducts()).filter((product) => product.isFeatured).slice(0, 5);
      if (featured.length === 0) return null;
      return (
        <section id="lo-mas-pedido" aria-labelledby="destacados-titulo" className="bg-marino text-crema">
          <div className="mx-auto max-w-7xl px-5 py-16 md:py-24">
            <SectionHeader
              id="destacados-titulo"
              title={blocks.featured.title}
              body={blocks.featured.subtitle}
              link={{ href: "/catalogo", label: "Ver todo el catálogo" }}
            />
            <FeatureGrid
              products={featured}
              swatches={swatches}
              featureSide="right"
              className="mt-10"
            />
          </div>
        </section>
      );
    }

    case "how":
      return (
        <section aria-labelledby="como-funciona-titulo" className="bg-crema text-marino">
          <div className="mx-auto max-w-7xl px-5 py-16 md:py-24">
            <SectionHeader id="como-funciona-titulo" title={blocks.how.title} />
            <ol className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {blocks.how.steps.map((step, index) => (
                <li key={step.title} className="flex flex-col gap-4 border-t-2 border-marino pt-5">
                  <div className="flex items-start justify-between">
                    <span className="numeric display text-[2.125rem] text-naranja-oscuro">{index + 1}</span>
                    <StepIllustration step={index} />
                  </div>
                  <h3 className="text-xl font-semibold">{step.title}</h3>
                  <p className="text-marino-3">{step.body}</p>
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
      // Aquí va quién hace las piezas. Impresora, materiales y colores están en «Preguntas».
      return (
        <section id="taller" aria-labelledby="taller-titulo" className="bg-crema text-marino">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:py-24 lg:grid-cols-2 lg:items-center lg:gap-16">
            <div>
              <h2 id="taller-titulo" className="display text-[clamp(2.1rem,4.4vw,3.375rem)]">
                {workshop.title}
              </h2>
              {workshop.body ? (
                <p className="mt-4 max-w-[46ch] text-lg text-marino-3">{workshop.body}</p>
              ) : null}
            </div>
            <figure className="overflow-hidden rounded-panel bg-marino p-6 text-crema">
              {video ? (
                <LazyVideo
                  src={video.url}
                  label={video.alt}
                  className="aspect-video w-full rounded-photo bg-marino object-cover"
                />
              ) : (
                <NozzleAnimation />
              )}
              <figcaption className="mt-4 text-sm text-crema-2">
                {video ? video.alt : "Ilustración: cada pieza se imprime capa por capa. Pronto, time-lapses reales del taller."}
              </figcaption>
            </figure>
          </div>
        </section>
      );
    }

    case "special_orders": {
      const special = blocks.special_orders;
      return (
        <section id="pedidos" aria-labelledby="pedidos-titulo" className="border-t border-marino-3 bg-marino text-crema">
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
                        <p className="text-sm text-crema-2">{example.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-8 text-sm text-crema-2">
                Tamaño máximo por pieza: 25.6 × 25.6 × 25.6 cm. No imprimimos personajes ni logos sin permiso de su dueño.
              </p>
            </div>
            <LeadForm />
          </div>
        </section>
      );
    }

    case "faq": {
      const workshop = blocks.workshop;
      const technical = workshop.materials.length > 0 || workshop.facts.length > 0 || swatches.length > 0;
      if (blocks.faq.items.length === 0 && !technical) return null;
      return (
        <section aria-labelledby="faq-titulo" className="bg-marino-2 text-crema">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHeader id="faq-titulo" title={blocks.faq.title} />
            </div>
            <div className="divide-y divide-marino-3 border-y border-marino-3">
              {blocks.faq.items.map((item) => (
                <FaqItem key={item.q} question={item.q}>
                  <p>{item.a}</p>
                </FaqItem>
              ))}
              {/* Lo técnico del taller vive aquí, cerrado: quien lo busca lo abre. Sale del bloque «Del taller». */}
              {workshop.materials.length > 0 ? (
                <FaqItem question="¿Con qué materiales imprimen?">
                  <ul className="flex flex-col gap-2">
                    {workshop.materials.map((material) => (
                      <li key={material.name}>
                        <span className="font-bold text-crema">{material.name}.</span> {material.body}
                      </li>
                    ))}
                  </ul>
                </FaqItem>
              ) : null}
              {swatches.length > 0 ? (
                <FaqItem question="¿Qué colores hay?">
                  <ul className="flex flex-wrap gap-x-5 gap-y-3">
                    {swatches.map((swatch) => (
                      <li key={swatch.hex} className="flex items-center gap-2">
                        <span
                          aria-hidden
                          className="size-5 rounded-full border border-white/30"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        {swatch.name}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3">Una pieza puede llevar hasta 4 colores.</p>
                </FaqItem>
              ) : null}
              {workshop.facts.length > 0 ? (
                <FaqItem question="¿Con qué impresora trabajan?">
                  <dl className="flex flex-col gap-2">
                    {workshop.facts.map((fact) => (
                      <div key={fact.value}>
                        <dt className="inline font-bold text-crema">{fact.value}</dt>
                        <dd className="inline">: {fact.label}.</dd>
                      </div>
                    ))}
                  </dl>
                </FaqItem>
              ) : null}
            </div>
          </div>
        </section>
      );
    }

    default:
      return null;
  }
}
