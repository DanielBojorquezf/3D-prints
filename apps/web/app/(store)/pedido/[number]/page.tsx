import {
  describeParams,
  formatPesos,
  paymentMethodLabels,
  paymentStatusLabels,
  shippingMethodLabels,
  type OrderStatus,
  type PaymentMethod,
  type ShippingMethod,
} from "@impresiones/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CardPayment } from "@/components/store/card-payment";
import { PaymentTicketButton } from "@/components/store/payment-ticket-button";
import { getShippingSettings } from "@/lib/orders/settings";
import { mercadoPagoConfig } from "@/lib/payments/mercadopago";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false } };

type Tracking = {
  id: string;
  number: string;
  status: OrderStatus;
  status_label: string;
  created_at: string;
  paid_at: string | null;
  expires_at: string | null;
  contact_name: string;
  email: string | null;
  subtotal_cents: number;
  shipping_cents: number;
  discount_cents: number;
  total_cents: number;
  shipping_method: ShippingMethod;
  tracking_code: string | null;
  payment_method: PaymentMethod | null;
  items: { product_name: string; variant_name: string; qty: number; params: unknown; unit_price_cents: number }[];
  payments: {
    method: string;
    status: keyof typeof paymentStatusLabels;
    amount_cents: number;
    ticket_url: string | null;
    reference: string | null;
    expires_at: string | null;
  }[];
  events: { to_status: OrderStatus; label: string; created_at: string }[];
};

const when = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

const pickupSteps: OrderStatus[] = ["pending_payment", "paid", "printing", "ready", "picked_up"];
const deliverySteps: OrderStatus[] = ["pending_payment", "paid", "printing", "ready", "shipped", "delivered"];
const stepLabels: Partial<Record<OrderStatus, string>> = {
  pending_payment: "Pedido recibido",
  paid: "Pago confirmado",
  printing: "Imprimiendo",
  ready: "Listo",
  picked_up: "Recogido",
  shipped: "Enviado",
  delivered: "Entregado",
};
const rank: Record<OrderStatus, number> = {
  pending_payment: 0,
  paid: 1,
  in_queue: 1,
  printing: 2,
  post_processing: 2,
  ready: 3,
  shipped: 4,
  picked_up: 4,
  delivered: 5,
  cancelled: -1,
  refunded: -1,
  expired: -1,
};

async function OrderTracking({ params, searchParams }: PageProps<"/pedido/[number]">) {
  const [{ number }, query] = await Promise.all([params, searchParams]);
  const token = typeof query.t === "string" ? query.t : "";
  const supabase = await createClient();
  const { data } = token ? await supabase.rpc("order_tracking", { p_number: number, p_token: token }) : { data: null };
  const order = data as Tracking | null;

  if (!order) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="display text-4xl">No encontramos el pedido</h1>
        <p className="max-w-[52ch] text-pizarra">
          Abre el enlace que te mandamos por correo; incluye una clave para ver tu pedido. Si tienes
          cuenta, también lo ves en{" "}
          <Link href="/cuenta/pedidos" className="underline">
            tus pedidos
          </Link>
          .
        </p>
      </div>
    );
  }

  const mp = mercadoPagoConfig();
  const pending = order.status === "pending_payment";
  const ticket = [...order.payments].reverse().find((payment) => payment.status === "pending" && (payment.ticket_url || payment.reference));
  const steps = order.shipping_method === "pickup" ? pickupSteps : deliverySteps;
  const current = rank[order.status];
  const settings = pending && order.payment_method === "manual" ? await getShippingSettings() : null;

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-8">
        <div>
          <p className="numeric text-pizarra">Pedido {order.number}</p>
          <h1 className="display mt-1 text-4xl">{order.status_label}</h1>
          <p className="mt-2 text-pizarra">Hecho el {when.format(new Date(order.created_at))}.</p>
        </div>

        {current >= 0 ? (
          <ol className="grid gap-3 sm:grid-cols-5" aria-label="Avance del pedido">
            {steps.map((step) => {
              const done = rank[step] <= current;
              return (
                <li
                  key={step}
                  className={`border-t-4 pt-2 text-sm ${done ? "border-naranja" : "border-linea text-pizarra"}`}
                >
                  {stepLabels[step]}
                  {done ? <span className="sr-only"> (hecho)</span> : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="rounded-panel border border-linea bg-blanco p-4">
            {order.status === "expired"
              ? "El pedido venció porque no recibimos el pago a tiempo. Puedes hacerlo de nuevo desde el catálogo."
              : "El pedido está cancelado. Si tienes dudas, escríbenos."}
          </p>
        )}

        {pending ? (
          <section className="flex flex-col gap-4 rounded-panel bg-blanco p-5">
            <h2 className="text-xl font-semibold">Paga tu pedido</h2>
            {order.expires_at ? (
              <p className="text-sm text-pizarra">
                Tienes hasta el {when.format(new Date(order.expires_at))}; después se cancela y
                liberamos las piezas.
              </p>
            ) : null}
            {order.payment_method === "card" ? (
              mp.configured ? (
                <CardPayment
                  publicKey={mp.publicKey}
                  number={order.number}
                  token={token}
                  amountCents={order.total_cents}
                  email={order.email ?? ""}
                />
              ) : (
                <p>El pago con tarjeta no está disponible por ahora. Escríbenos y te damos los datos para transferir.</p>
              )
            ) : order.payment_method === "oxxo" || order.payment_method === "spei" ? (
              ticket ? (
                <div className="flex flex-col items-start gap-3">
                  <p>
                    {order.payment_method === "oxxo"
                      ? `Paga ${formatPesos(order.total_cents)} en efectivo en cualquier OXXO con esta referencia.`
                      : `Transfiere ${formatPesos(order.total_cents)} desde tu banco a esta CLABE.`}
                  </p>
                  {ticket.reference ? <p className="numeric text-2xl font-semibold">{ticket.reference}</p> : null}
                  {ticket.ticket_url ? (
                    <a
                      href={ticket.ticket_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-12 items-center rounded-pill bg-naranja px-5 font-semibold text-marino"
                    >
                      {order.payment_method === "oxxo"
                        ? "Ver ficha de OXXO"
                        : "Ver datos de transferencia"}
                    </a>
                  ) : null}
                  <p className="text-sm text-pizarra">
                    El pago se confirma solo; te avisamos por correo.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p>Aún no tenemos tu ficha de pago.</p>
                  <PaymentTicketButton number={order.number} token={token} />
                </div>
              )
            ) : (
              <p>{settings?.manual_payment_instructions}</p>
            )}
          </section>
        ) : null}

        <section>
          <h2 className="text-xl font-semibold">Artículos</h2>
          <ul className="mt-3 divide-y divide-linea border-y border-linea">
            {order.items.map((item, index) => (
              <li key={index} className="flex justify-between gap-4 py-3">
                <span>
                  {item.qty} × {item.product_name}
                  <span className="block text-sm text-pizarra">
                    {[item.variant_name, describeParams(item.params)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="numeric">{formatPesos(item.unit_price_cents * item.qty)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <aside className="flex h-fit flex-col gap-4 rounded-panel bg-blanco p-5">
        <dl className="flex flex-col gap-2">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd className="numeric">{formatPesos(order.subtotal_cents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Envío</dt>
            <dd className="numeric">{order.shipping_cents === 0 ? "Gratis" : formatPesos(order.shipping_cents)}</dd>
          </div>
          {order.discount_cents > 0 ? (
            <div className="flex justify-between">
              <dt>Descuento</dt>
              <dd className="numeric">−{formatPesos(order.discount_cents)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-lg font-semibold">
            <dt>Total</dt>
            <dd className="numeric">{formatPesos(order.total_cents)}</dd>
          </div>
        </dl>
        <div className="border-t border-linea pt-4 text-sm">
          <p className="font-semibold">Entrega</p>
          <p className="text-pizarra">{shippingMethodLabels[order.shipping_method]}</p>
          {order.tracking_code ? (
            <p className="mt-1">
              Guía: <span className="numeric">{order.tracking_code}</span>
            </p>
          ) : null}
        </div>
        {order.payment_method ? (
          <div className="border-t border-linea pt-4 text-sm">
            <p className="font-semibold">Pago</p>
            <p className="text-pizarra">{paymentMethodLabels[order.payment_method]}</p>
            {order.paid_at ? (
              <p className="mt-1">Pagado el {when.format(new Date(order.paid_at))}</p>
            ) : null}
          </div>
        ) : null}
        {order.events.length > 0 ? (
          <div className="border-t border-linea pt-4 text-sm">
            <p className="font-semibold">Historial</p>
            <ul className="mt-2 flex flex-col gap-1 text-pizarra">
              {order.events.map((event, index) => (
                <li key={index}>
                  {when.format(new Date(event.created_at))} · {event.label}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

export default function OrderPage(props: PageProps<"/pedido/[number]">) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:py-12">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <OrderTracking {...props} />
      </Suspense>
    </div>
  );
}
