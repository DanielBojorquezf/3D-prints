import { legalSlugs } from "@impresiones/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SimpleText } from "@/components/store/simple-text";
import { getStoreContent } from "@/lib/store/data";

const documents = [
  { slug: "envios-y-devoluciones", label: "Envíos y devoluciones" },
  { slug: "terminos", label: "Términos y condiciones" },
  { slug: "privacidad", label: "Aviso de privacidad" },
];

export async function generateMetadata({ params }: PageProps<"/legal/[doc]">): Promise<Metadata> {
  const { doc } = await params;
  const section = legalSlugs[doc];
  if (!section) return { title: "Documento no encontrado · Impresiones" };
  const block = (await getStoreContent()).blocks[section];
  return { title: `${block.title} · Impresiones`, alternates: { canonical: `/legal/${doc}` } };
}

async function LegalDocument({ doc }: { doc: string }) {
  const section = legalSlugs[doc];
  if (!section) notFound();
  const block = (await getStoreContent()).blocks[section];

  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 md:py-16 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Documentos legales" className="flex flex-row flex-wrap gap-2 lg:flex-col">
        {documents.map((item) => (
          <Link
            key={item.slug}
            href={`/legal/${item.slug}`}
            aria-current={item.slug === doc ? "page" : undefined}
            className={`rounded-pill px-4 py-2 text-sm ${item.slug === doc ? "bg-grafito text-blanco" : "bg-blanco hover:bg-linea"}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <article className="max-w-[72ch]">
        <h1 className="display text-[clamp(2.1rem,4.4vw,3.375rem)]">{block.title}</h1>
        {block.review_note ? (
          <p className="mt-4 rounded-panel border border-linea bg-blanco px-4 py-3 text-sm">{block.review_note}</p>
        ) : null}
        <div className="mt-8">
          <SimpleText source={block.body} />
        </div>
      </article>
    </div>
  );
}

export default function LegalPage({ params }: PageProps<"/legal/[doc]">) {
  return (
    <Suspense fallback={<div className="mx-auto min-h-[60vh] max-w-7xl px-5 py-12" />}>
      {params.then(({ doc }) => (
        <LegalDocument doc={doc} />
      ))}
    </Suspense>
  );
}
