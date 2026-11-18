import {
  channelLabels,
  describeParams,
  formatPesos,
  nextStatuses,
  orderStatusLabels,
  paymentMethodLabels,
  paymentStatusLabels,
  shippingMethodLabels,
  transitionActionLabels,
  type OrderStatus,
  type PaymentMethod,
} from "@impresiones/shared";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm } from "@/components/admin/ops/action-form";
import { OrderStatusBadge } from "@/components/admin/ops/order-status-badge";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import {
  Card,
  CardTitle,
  Checkbox,
  NativeSelect,
  PageHeader,
  Textarea,
} from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { requireRole, staffRoleList } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import {
  addOrderNote,
  recordManualPaymentAction,
  transitionOrderAction,
  updateOrderShipping,
} from "../actions";

const when = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});
const labOnly: OrderStatus[] = ["in_queue", "printing", "post_processing", "ready"];
const printJobLabels = {
  queued: "En cola",
  printing: "Imprimiendo",
  done: "Terminada",
  failed: "Falló",
  cancelled: "Cancelada",
} as const;

type Address = {
  street?: string;
  extNumber?: string;
  intNumber?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip?: string;
  references?: string;
};

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function OrderDetailPage({ params }: PageProps<"/admin/pedidos/[number]">) {
  const user = await requireRole(staffRoleList);
  const { number } = await params;
  const supabase = await createClient();
  const { data: order, error } = await supabase
    .from("orders")
    .select(
      `*, order_items ( id, product_name, variant_name, sku, qty, params, unit_price_cents, fulfillment, reserved_qty, preview_path, final_3mf_path, model_version_id, order_item_costs ( unit_cost_cents, source ) ),
       payments ( id, provider, method, status, status_detail, amount_cents, reference, ticket_url, note, created_at ),
       order_events ( id, kind, from_status, to_status, message, is_internal, created_at, actor:profiles ( full_name ) ),
       print_jobs ( id, title, qty, status, grams_used, created_at )`,
    )
    .eq("number", number.toUpperCase())
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el pedido: ${error.message}`);
  if (!order) notFound();

  const role = user.role;
  const sells = role === "owner" || role === "admin" || role === "ventas";
  const seesCosts = role === "owner" || role === "admin";
  const status = order.status;
  const actions = nextStatuses(status, order.shipping_method).filter(
    (to) => to !== "paid" && (sells || labOnly.includes(to)),
  );

  const storage = createAdminClient().storage.from("models");
  const files = await Promise.all(
    order.order_items.map(async (item) => {
      const [preview, final3mf] = await Promise.all([
        item.preview_path
          ? storage.createSignedUrl(item.preview_path, 60 * 30)
          : Promise.resolve({ data: null }),
        item.final_3mf_path
          ? storage.createSignedUrl(item.final_3mf_path, 60 * 30, { download: true })
          : Promise.resolve({ data: null }),
      ]);
      return {
        id: item.id,
        preview: preview.data?.signedUrl ?? null,
        final3mf: final3mf.data?.signedUrl ?? null,
      };
    }),
  );
  const fileFor = (id: string) => files.find((file) => file.id === id);
  const address = (order.shipping_address ?? {}) as Address;
  const events = [...order.order_events].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const approved = order.payments
    .filter((payment) => payment.status === "approved")
    .reduce((total, payment) => total + payment.amount_cents, 0);
  const costCents = order.order_items.reduce(
    (total, item) => total + (item.order_item_costs?.unit_cost_cents ?? 0) * item.qty,
    0,
  );

  return (
    <>
      <Link href="/admin/pedidos" className="text-sm text-muted-foreground">
        Pedidos
      </Link>
      <PageHeader
        title={`Pedido ${order.number}`}
        description={`${channelLabels[order.channel]} · ${when.format(new Date(order.created_at))}${
          order.expires_at && status === "pending_payment"
            ? ` · vence ${when.format(new Date(order.expires_at))}`
            : ""
        }`}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={status} />
            {order.needs_review ? <Badge variant="destructive">Revisar</Badge> : null}
          </span>
        }
      />
      {order.needs_review && order.review_reason ? (
        <p
          role="status"
          className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
        >
          {order.review_reason}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle>Artículos</CardTitle>
            <ul className="mt-3 divide-y">
              {order.order_items.map((item) => {
                const file = fileFor(item.id);
                return (
                  <li key={item.id} className="flex flex-wrap items-start gap-4 py-3">
                    {file?.preview ? (
                      // eslint-disable-next-line @next/next/no-img-element -- URL firmada de Storage que vence
                      <img
                        src={file.preview}
                        alt={`Vista previa de ${item.product_name}`}
                        className="size-20 rounded-lg border object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {item.qty} × {item.product_name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {[item.sku, item.variant_name, describeParams(item.params)]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-1">
                        <Badge variant="outline">
                          {item.fulfillment === "from_stock"
                            ? `De existencias (${item.reserved_qty} apartadas)`
                            : "Se imprime"}
                        </Badge>
                        {file?.final3mf ? (
                          <a href={file.final3mf} className="text-sm underline">
                            Descargar 3MF final
                          </a>
                        ) : item.fulfillment === "print" && status !== "pending_payment" ? (
                          <span className="text-xs text-muted-foreground">
                            El 3MF final se genera en el worker.
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      <p>{formatPesos(item.unit_price_cents * item.qty)}</p>
                      {seesCosts && item.order_item_costs ? (
                        <p className="text-xs text-muted-foreground">
                          Costo {formatPesos(item.order_item_costs.unit_cost_cents * item.qty)}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            <dl className="mt-3 grid max-w-xs gap-1 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatPesos(order.subtotal_cents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Envío</dt>
                <dd className="tabular-nums">{formatPesos(order.shipping_cents)}</dd>
              </div>
              {order.discount_cents > 0 ? (
                <div className="flex justify-between">
                  <dt>Descuento</dt>
                  <dd className="tabular-nums">−{formatPesos(order.discount_cents)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatPesos(order.total_cents)}</dd>
              </div>
              {seesCosts ? (
                <div className="flex justify-between text-muted-foreground">
                  <dt>Margen estimado</dt>
                  <dd className="tabular-nums">{formatPesos(order.subtotal_cents - costCents)}</dd>
                </div>
              ) : null}
            </dl>
          </Card>

          {sells ? (
            <Card>
              <CardTitle>Pagos</CardTitle>
              {order.payments.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">Sin pagos registrados.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-2 text-sm">
                  {order.payments.map((payment) => (
                    <li
                      key={payment.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {payment.provider === "mercadopago"
                          ? "Mercado Pago"
                          : payment.provider === "cash"
                            ? "Efectivo"
                            : "Transferencia"}
                        {payment.method ? ` · ${payment.method}` : ""} ·{" "}
                        {when.format(new Date(payment.created_at))}
                        {payment.reference ? (
                          <span className="text-muted-foreground"> · ref. {payment.reference}</span>
                        ) : null}
                        {payment.note ? (
                          <span className="block text-xs text-muted-foreground">
                            {payment.note}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge
                          variant={
                            payment.status === "approved"
                              ? "success"
                              : payment.status === "pending"
                                ? "warning"
                                : "outline"
                          }
                        >
                          {paymentStatusLabels[payment.status]}
                        </Badge>
                        <span className="tabular-nums">{formatPesos(payment.amount_cents)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {sells && (status === "pending_payment" || status === "expired") ? (
                <ActionForm
                  action={recordManualPaymentAction}
                  className="mt-4 flex-row flex-wrap items-end gap-2 border-t pt-4"
                >
                  <input type="hidden" name="orderId" value={order.id} />
                  <input type="hidden" name="number" value={order.number} />
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Forma
                    <NativeSelect name="provider" className="w-36">
                      <option value="cash">Efectivo</option>
                      <option value="transfer_manual">Transferencia</option>
                    </NativeSelect>
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Monto (pesos)
                    <Input
                      name="amount"
                      defaultValue={((order.total_cents - approved) / 100).toFixed(2)}
                      className="h-8 w-28"
                      required
                    />
                  </label>
                  <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
                    Nota
                    <Input name="note" placeholder="Folio de la transferencia" className="h-8" />
                  </label>
                  <Button type="submit" size="sm">
                    Registrar pago
                  </Button>
                </ActionForm>
              ) : null}
            </Card>
          ) : null}

          {order.print_jobs.length > 0 ? (
            <Card>
              <CardTitle>Impresiones</CardTitle>
              <ul className="mt-3 flex flex-col gap-1 text-sm">
                {order.print_jobs.map((job) => (
                  <li key={job.id} className="flex justify-between gap-2">
                    <span>
                      {job.qty} × {job.title}
                    </span>
                    <span className="flex items-center gap-2">
                      {Number(job.grams_used) > 0 ? (
                        <span className="tabular-nums text-muted-foreground">
                          {Number(job.grams_used)} g
                        </span>
                      ) : null}
                      <Badge variant="outline">{printJobLabels[job.status]}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
              <Link href="/admin/cola" className="mt-2 inline-block text-sm underline">
                Ver cola
              </Link>
            </Card>
          ) : null}

          <Card>
            <CardTitle>Historial</CardTitle>
            <ol className="mt-3 flex flex-col gap-2 text-sm">
              {events.map((event) => (
                <li key={event.id} className="flex flex-wrap gap-x-2">
                  <span className="text-muted-foreground tabular-nums">
                    {when.format(new Date(event.created_at))}
                  </span>
                  <span>
                    {event.kind === "status" && event.to_status
                      ? `${event.from_status ? `${orderStatusLabels[event.from_status]} → ` : ""}${orderStatusLabels[event.to_status]}`
                      : event.kind === "note"
                        ? "Nota"
                        : event.kind === "payment"
                          ? "Pago"
                          : "Aviso"}
                    {event.message ? `: ${event.message}` : ""}
                    {event.actor?.full_name ? (
                      <span className="text-muted-foreground"> · {event.actor.full_name}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ol>
            <ActionForm action={addOrderNote} className="mt-4 border-t pt-4">
              <input type="hidden" name="orderId" value={order.id} />
              <input type="hidden" name="number" value={order.number} />
              <Textarea
                name="message"
                placeholder="Nota interna: llamada, acuerdo, detalle de la pieza…"
                required
              />
              <div>
                <Button type="submit" size="sm" variant="outline">
                  Agregar nota
                </Button>
              </div>
            </ActionForm>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          {actions.length > 0 ? (
            <Card>
              <CardTitle>Siguiente paso</CardTitle>
              <div className="mt-3 flex flex-col gap-2">
                {actions.map((to) => (
                  <ActionForm
                    key={to}
                    action={transitionOrderAction}
                    confirm={
                      to === "cancelled"
                        ? "¿Cancelar el pedido? Se liberan las piezas apartadas."
                        : undefined
                    }
                  >
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="number" value={order.number} />
                    <input type="hidden" name="to" value={to} />
                    <Button
                      type="submit"
                      variant={to === "cancelled" || to === "refunded" ? "outline" : "default"}
                      className="w-full"
                    >
                      {transitionActionLabels[to]}
                    </Button>
                  </ActionForm>
                ))}
              </div>
              {status === "pending_payment" ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Para marcarlo pagado, registra el pago en efectivo o transferencia.
                </p>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <CardTitle>Cliente</CardTitle>
            <p className="mt-2 text-sm">{order.contact_name}</p>
            {order.guest_email ? (
              <p className="text-sm text-muted-foreground">{order.guest_email}</p>
            ) : null}
            {order.guest_phone ? (
              <a
                className="text-sm underline"
                href={`https://wa.me/${order.guest_phone.replace(/\D/g, "").replace(/^(\d{10})$/, "52$1")}`}
              >
                {order.guest_phone}
              </a>
            ) : null}
            {order.notes ? <p className="mt-2 text-sm">“{order.notes}”</p> : null}
            <p className="mt-3 text-sm">
              {order.payment_method
                ? paymentMethodLabels[order.payment_method as PaymentMethod]
                : "Sin método de pago"}
            </p>
            {sells && order.public_token ? (
              <a
                href={`/pedido/${order.number}?t=${order.public_token}`}
                className="mt-1 inline-block text-sm underline"
                target="_blank"
                rel="noreferrer"
              >
                Ver como cliente
              </a>
            ) : null}
          </Card>

          <Card>
            <CardTitle>Entrega</CardTitle>
            <p className="mt-2 text-sm">
              {shippingMethodLabels[order.shipping_method]}
              {order.shipping_zone ? ` · ${order.shipping_zone}` : ""}
            </p>
            {address.street ? (
              <address className="mt-1 text-sm not-italic text-muted-foreground">
                {address.street} {address.extNumber}
                {address.intNumber ? ` int. ${address.intNumber}` : ""}, {address.neighborhood}
                <br />
                {address.zip} {address.city}, {address.state}
                {address.references ? (
                  <>
                    <br />
                    {address.references}
                  </>
                ) : null}
              </address>
            ) : null}
            {sells ? (
              <ActionForm action={updateOrderShipping} className="mt-4 border-t pt-4">
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="number" value={order.number} />
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Guía de paquetería
                  <Input
                    name="trackingCode"
                    defaultValue={order.tracking_code ?? ""}
                    className="h-8"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Notas internas
                  <Textarea name="internalNotes" defaultValue={order.internal_notes} />
                </label>
                <Checkbox
                  name="needsReview"
                  defaultChecked={order.needs_review}
                  label="Necesita revisión"
                />
                <div>
                  <Button type="submit" size="sm" variant="outline">
                    Guardar datos
                  </Button>
                </div>
              </ActionForm>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}
