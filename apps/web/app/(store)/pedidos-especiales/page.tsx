import type { Metadata } from "next";
import { Suspense } from "react";

import { PartIllustration } from "@/components/store/illustrations";
import { LeadForm } from "@/components/store/lead-form";
import { getStoreContent } from "@/lib/store/data";

export const metadata: Metadata = {
  title: "Pedidos especiales",
  description: "Refacciones a medida y piezas únicas. Sube una foto o un archivo y te cotizamos.",
  alternates: { canonical: "/pedidos-especiales" },
};

const limits = [
  { value: "25 cm", label: "Por lado, como máximo" },
  { value: "4", label: "Colores en una impresión" },
  { value: "PLA · PETG", label: "Materiales en el taller" },
];

async function Examples() {
  const { blocks } = await getStoreContent();
  const examples = blocks.special_orders.examples;
  if (examples.length === 0) return null;
  return (
    <section aria-labelledby="ejemplos-titulo" className="mt-12">
      <h2 id="ejemplos-titulo" className="display text-2xl">
        Lo que nos piden seguido
      </h2>
      <ul className="mt-6 grid gap-6 sm:grid-cols-2">
        {examples.map((example, index) => (
          <li key={example.title} className="flex gap-4">
            <PartIllustration index={index} />
            <div>
              <p className="font-semibold">{example.title}</p>
              <p className="text-sm text-pizarra">{example.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function SpecialOrdersPage() {
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-5 py-10 md:py-14 lg:grid-cols-[1.1fr_1fr]">
      <div className="min-w-0">
        <h1 className="display text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95]">
          Pedidos especiales
        </h1>
        <p className="mt-5 max-w-[48ch] text-lg text-pizarra">
          Refacciones, piezas a medida y regalos que no están en el catálogo. Sube una foto o un
          archivo STL, 3MF o STEP y te cotizamos con el filamento y el tiempo reales de la
          impresión.
        </p>
        <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-panel bg-linea sm:grid-cols-3">
          {limits.map((item) => (
            <div
              key={item.label}
              className="flex flex-col bg-blanco p-4 last:col-span-2 sm:last:col-span-1"
            >
              <dt className="order-2 mt-1 text-sm text-pizarra">{item.label}</dt>
              <dd className="order-1 display text-xl sm:text-2xl">{item.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 max-w-[48ch] text-sm text-pizarra">
          No imprimimos personajes ni logos de marcas sin permiso del dueño.
        </p>
        <Suspense fallback={null}>
          <Examples />
        </Suspense>
      </div>
      <div className="min-w-0 self-start rounded-panel bg-blanco p-5 md:p-8 lg:sticky lg:top-24">
        <h2 className="display text-2xl">Pide tu cotización</h2>
        <p className="mt-2 text-sm text-pizarra">
          Te respondemos por WhatsApp o correo con el precio y la fecha de entrega.
        </p>
        <div className="mt-6">
          <LeadForm />
        </div>
      </div>
    </div>
  );
}
