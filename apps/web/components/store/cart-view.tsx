"use client";

import { formatPesos } from "@impresiones/shared";
import Link from "next/link";

import { setQuantity, useCart } from "@/lib/store/cart";

export function CartView() {
  const items = useCart();
  const subtotal = items
    .filter((item) => item.available)
    .reduce((total, item) => total + item.priceCents * item.quantity, 0);
  const blocked = items.some((item) => !item.available);

  if (items.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-start gap-4 rounded-panel bg-blanco p-6 md:p-10">
        <p className="display text-2xl">Tu carrito está vacío</p>
        <p className="max-w-[44ch] text-pizarra">
          Elige una pieza del catálogo o personaliza un llavero con tu nombre desde la página de
          inicio.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/catalogo"
            className="inline-flex h-12 items-center rounded-pill bg-naranja px-5 font-semibold text-marino hover:bg-naranja-vivo"
          >
            Ver catálogo
          </Link>
          <Link
            href="/"
            className="inline-flex h-12 items-center rounded-pill border border-marino px-5 font-semibold"
          >
            Personalizar un llavero
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 grid gap-10 md:grid-cols-[1fr_280px]">
      <ul className="divide-y divide-linea border-y border-linea">
        {items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <Link href={`/p/${item.productSlug}`} className="font-semibold">
                {item.productName}
              </Link>
              <p className="text-sm text-pizarra">
                {[item.variantName, item.text ? `"${item.text}"` : null, item.colorName]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {!item.available ? (
                <p className="text-sm">Este producto ya no está a la venta. Quítalo para continuar.</p>
              ) : item.priceChanged ? (
                <p className="text-sm">El precio cambió desde que lo agregaste; ves el precio vigente.</p>
              ) : null}
            </div>
            <div className="flex items-center gap-3">
              <label className="sr-only" htmlFor={`qty-${item.key}`}>
                Cantidad de {item.productName}
              </label>
              <input
                id={`qty-${item.key}`}
                type="number"
                min={1}
                max={20}
                value={item.quantity}
                onChange={(event) => setQuantity(item.key, Math.max(1, Number(event.target.value) || 1))}
                className="h-10 w-16 rounded-md border border-linea bg-blanco px-2"
              />
              <p className="numeric w-24 text-right">{formatPesos(item.priceCents * item.quantity)}</p>
              <button type="button" onClick={() => setQuantity(item.key, 0)} className="text-sm underline">
                Quitar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <aside className="flex h-fit flex-col gap-3 rounded-panel bg-blanco p-5">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="numeric">{formatPesos(subtotal)}</span>
        </div>
        <p className="text-sm text-pizarra">El envío se calcula al elegir cómo lo recibes.</p>
        {blocked ? (
          <p className="text-sm">Quita los productos que ya no están a la venta para continuar.</p>
        ) : (
          <Link
            href="/checkout"
            className="inline-flex h-12 items-center justify-center rounded-pill bg-naranja px-5 text-marino"
          >
            Continuar al pago
          </Link>
        )}
        <p className="text-sm text-pizarra">Tarjeta, OXXO o SPEI.</p>
      </aside>
    </div>
  );
}
