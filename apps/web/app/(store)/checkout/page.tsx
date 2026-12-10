import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CheckoutForm } from "@/components/store/checkout-form";
import { getCurrentUser } from "@/lib/auth";
import { getShippingSettings } from "@/lib/orders/settings";
import { mercadoPagoConfig } from "@/lib/payments/mercadopago";
import { getCart } from "@/lib/store/cart-server";

export const metadata: Metadata = { title: "Pagar", robots: { index: false } };

async function Checkout() {
  const [cart, settings, user] = await Promise.all([getCart(), getShippingSettings(), getCurrentUser()]);

  if (cart.lines.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-start gap-4">
        <p className="text-pizarra">Tu carrito está vacío.</p>
        <Link
          href="/catalogo"
          className="inline-flex h-12 items-center rounded-pill bg-naranja px-5 text-marino"
        >
          Ver catálogo
        </Link>
      </div>
    );
  }

  return (
    <CheckoutForm
      lines={cart.lines
        .filter((line) => line.available)
        .map((line) => ({
          id: line.id,
          name: line.productName,
          detail: [line.variantName, line.params.text ? `"${line.params.text}"` : null, line.params.colorName]
            .filter(Boolean)
            .join(" · "),
          qty: line.qty,
          totalCents: line.unitPriceCents * line.qty,
        }))}
      subtotalCents={cart.subtotalCents}
      blocked={cart.hasUnavailable}
      settings={settings}
      onlinePayments={mercadoPagoConfig().configured}
      defaults={{ name: user?.fullName ?? "", email: user?.email ?? "" }}
    />
  );
}

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:py-12">
      <h1 className="display text-4xl">Pagar</h1>
      <Suspense fallback={<div className="mt-8 min-h-[50vh]" />}>
        <Checkout />
      </Suspense>
    </div>
  );
}
