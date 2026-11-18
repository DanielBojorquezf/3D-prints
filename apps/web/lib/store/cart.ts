"use client";

import { useSyncExternalStore } from "react";

import { addCartItem, getCartSummary, updateCartItem, type CartResult } from "@/app/(store)/carrito/actions";
import type { CartView } from "@/lib/store/cart-server";

/** Línea del carrito tal como la ve la UI. El carrito vive en el servidor; esto es su reflejo en el navegador. */
export type CartItem = {
  key: string;
  variantId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  /** Precio vigente del catálogo, revalidado en el servidor. */
  priceCents: number;
  quantity: number;
  text?: string;
  colorName?: string;
  priceChanged: boolean;
  available: boolean;
};

const empty: CartItem[] = [];
const listeners = new Set<() => void>();
let items: CartItem[] = empty;
let status: "idle" | "loading" | "ready" = "idle";

function fromView(view: CartView): CartItem[] {
  return view.lines.map((line) => ({
    key: line.id,
    variantId: line.variantId,
    productSlug: line.productSlug,
    productName: line.productName,
    variantName: line.variantName,
    priceCents: line.unitPriceCents,
    quantity: line.qty,
    text: line.params.text,
    colorName: line.params.colorName,
    priceChanged: line.unitPriceCents !== line.addedPriceCents,
    available: line.available,
  }));
}

function publish(view: CartView) {
  items = view.lines.length === 0 ? empty : fromView(view);
  status = "ready";
  listeners.forEach((listener) => listener());
}

export async function refreshCart() {
  status = "loading";
  try {
    publish(await getCartSummary());
  } catch {
    status = "idle";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (status === "idle") void refreshCart();
  return () => {
    listeners.delete(listener);
  };
}

export function useCart() {
  return useSyncExternalStore(
    subscribe,
    () => items,
    () => empty,
  );
}

async function apply(result: Promise<CartResult>) {
  try {
    const value = await result;
    publish(value.cart);
    return { ok: value.ok, message: value.message };
  } catch {
    return { ok: false, message: "No se pudo actualizar el carrito. Revisa tu conexión e intenta de nuevo." };
  }
}

export function addToCart(
  item: { variantId: string; text?: string; colorName?: string } & Partial<Pick<CartItem, "productName">>,
  quantity = 1,
) {
  return apply(
    addCartItem({
      variantId: item.variantId,
      qty: quantity,
      params: {
        ...(item.text ? { text: item.text } : {}),
        ...(item.colorName ? { colorName: item.colorName } : {}),
      },
    }),
  );
}

export function setQuantity(key: string, quantity: number) {
  return apply(updateCartItem(key, Math.max(0, Math.min(quantity, 20))));
}

/** Después de pagar el servidor ya vació el carrito; esto solo limpia el reflejo local. */
export function clearCart() {
  items = empty;
  listeners.forEach((listener) => listener());
}
