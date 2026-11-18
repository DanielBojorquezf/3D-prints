import { formatPesos, orderStatusLabels } from "@impresiones/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mis pedidos · Impresiones", robots: { index: false } };

const when = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Mexico_City",
});

async function Orders() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?siguiente=/cuenta/pedidos");

  const supabase = await createClient();
  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      "id, number, status, total_cents, created_at, public_token, order_items ( qty, product_name )",
    )
    .eq("profile_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return <p className="mt-6">No se pudieron cargar tus pedidos. Recarga la página.</p>;
  if (!orders || orders.length === 0) {
    return (
      <div className="mt-6 flex flex-col items-start gap-4">
        <p className="text-acero">Aún no tienes pedidos.</p>
        <Link
          href="/catalogo"
          className="inline-flex h-12 items-center rounded-pill bg-cobalto px-5 text-blanco"
        >
          Ver catálogo
        </Link>
      </div>
    );
  }

  return (
    <ul className="mt-6 divide-y divide-linea border-y border-linea">
      {orders.map((order) => (
        <li key={order.id}>
          <Link
            href={`/pedido/${order.number}?t=${order.public_token}`}
            className="flex flex-wrap items-center justify-between gap-3 py-4 hover:bg-blanco"
          >
            <span>
              <span className="numeric font-semibold">{order.number}</span>
              <span className="block text-sm text-acero">
                {when.format(new Date(order.created_at))} ·{" "}
                {order.order_items.map((item) => `${item.qty} × ${item.product_name}`).join(", ")}
              </span>
            </span>
            <span className="flex items-center gap-4">
              <span className="text-sm">{orderStatusLabels[order.status]}</span>
              <span className="numeric">{formatPesos(order.total_cents)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function MyOrdersPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 md:py-12">
      <Link href="/cuenta" className="text-sm text-acero">
        Mi cuenta
      </Link>
      <h1 className="display mt-2 text-4xl">Mis pedidos</h1>
      <Suspense fallback={<div className="mt-6 min-h-[40vh]" />}>
        <Orders />
      </Suspense>
    </div>
  );
}
