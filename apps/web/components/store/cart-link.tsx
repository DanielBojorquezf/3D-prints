"use client";

import Link from "next/link";

import { useCart } from "@/lib/store/cart";

export function CartLink() {
  const items = useCart();
  const count = items.reduce((total, item) => total + item.quantity, 0);
  return (
    <Link href="/carrito" className="inline-flex items-center gap-2">
      Carrito
      {count > 0 ? (
        <span className="numeric inline-flex min-w-6 justify-center rounded-pill bg-naranja px-2 text-sm text-marino">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
