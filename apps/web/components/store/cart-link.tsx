"use client";

import Link from "next/link";

import { useCart } from "@/lib/store/cart";

export function CartLink() {
  const items = useCart();
  const count = items.reduce((total, item) => total + item.quantity, 0);
  return (
    <Link
      href="/carrito"
      className="inline-flex items-center gap-2 rounded-pill border border-white/30 px-4 py-2 text-crema hover:border-crema"
    >
      Carrito
      {count > 0 ? (
        <span className="numeric inline-flex min-w-5 justify-center rounded-pill bg-naranja px-1.5 text-sm font-bold text-marino">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
