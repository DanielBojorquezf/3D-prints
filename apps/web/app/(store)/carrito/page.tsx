import type { Metadata } from "next";

import { CartView } from "@/components/store/cart-view";

export const metadata: Metadata = { title: "Carrito · Impresiones", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:py-14">
      <h1 className="display text-[clamp(2.5rem,5vw,3.5rem)] leading-[0.95]">Carrito</h1>
      <CartView />
    </div>
  );
}
