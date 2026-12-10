"use client";

import { formatPesos } from "@impresiones/shared";
import Link from "next/link";
import { useState } from "react";

import { addToCart } from "@/lib/store/cart";

export type VariantAvailability = { label: string; canBuy: boolean };

export function ProductPurchase({
  slug,
  name,
  leadTimeDays,
  variants,
  availability,
}: {
  slug: string;
  name: string;
  leadTimeDays: number;
  variants: { id: string; name: string; priceCents: number; compareAtCents: number | null }[];
  availability?: Record<string, VariantAvailability>;
}) {
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const variant = variants.find((item) => item.id === variantId) ?? variants[0];
  if (!variant) return null;
  const status = availability?.[variant.id] ?? { label: `Listo en ${leadTimeDays} días`, canBuy: true };

  return (
    <div className="flex flex-col gap-4">
      <p className="numeric text-2xl">
        {formatPesos(variant.priceCents)}
        {variant.compareAtCents && variant.compareAtCents > variant.priceCents ? (
          <s className="ml-3 text-lg text-pizarra">{formatPesos(variant.compareAtCents)}</s>
        ) : null}
      </p>
      {variants.length > 1 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm text-pizarra">Variante</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === variant.id}
                onClick={() => setVariantId(item.id)}
                className={`h-10 rounded-pill border px-4 text-sm ${
                  item.id === variant.id
                    ? "border-marino bg-marino text-blanco"
                    : "border-linea bg-blanco"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      {status.canBuy ? (
        <label className="flex w-32 flex-col gap-2 text-sm text-pizarra">
          Cantidad
          <input
            type="number"
            min={1}
            max={20}
            value={quantity}
            onChange={(event) =>
              setQuantity(Math.max(1, Math.min(20, Number(event.target.value) || 1)))
            }
            className="h-11 rounded-md border border-linea bg-blanco px-3 text-marino"
          />
        </label>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        {status.canBuy ? (
          <button
            type="button"
            disabled={pending}
            onClick={async () => {
              setPending(true);
              const result = await addToCart({ variantId: variant.id }, quantity);
              setPending(false);
              setNotice(result.ok ? `${quantity} × ${name} (${variant.name}) agregado al carrito.` : result.message);
            }}
            className="inline-flex h-12 items-center rounded-pill bg-naranja px-5 text-marino disabled:opacity-50"
          >
            Agregar al carrito
          </button>
        ) : (
          <Link
            href={`/pedidos-especiales?producto=${encodeURIComponent(slug)}`}
            className="inline-flex h-12 items-center rounded-pill border border-marino px-5"
          >
            Avísame
          </Link>
        )}
        <p className="text-pizarra">{status.label}</p>
      </div>
      <p role="status" className="text-sm">
        {notice ? (
          <>
            {notice} <Link href="/carrito" className="underline">Ver carrito</Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
