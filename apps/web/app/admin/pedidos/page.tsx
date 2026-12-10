import { channelLabels, formatPesos, orderStatuses, orderStatusLabels, salesChannels, shippingMethodLabels, type OrderStatus } from "@impresiones/shared";
import Link from "next/link";

import { OrderStatusBadge } from "@/components/admin/ops/order-status-badge";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { requireRole, staffRoleList } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const when = new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short", timeZone: "America/Mexico_City" });

const views = {
  activos: { label: "En proceso", statuses: ["paid", "in_queue", "printing", "post_processing", "ready", "shipped"] },
  pendientes: { label: "Pendientes de pago", statuses: ["pending_payment"] },
  cerrados: { label: "Cerrados", statuses: ["delivered", "picked_up", "cancelled", "refunded", "expired"] },
  todos: { label: "Todos", statuses: [...orderStatuses] },
} satisfies Record<string, { label: string; statuses: OrderStatus[] }>;

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function OrdersPage({ searchParams }: PageProps<"/admin/pedidos">) {
  const user = await requireRole(staffRoleList);
  const query = await searchParams;
  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");
  const view = (one("vista") in views ? one("vista") : "activos") as keyof typeof views;
  const status = (orderStatuses as readonly string[]).includes(one("estado")) ? (one("estado") as OrderStatus) : null;
  const channel = (salesChannels as readonly string[]).includes(one("canal")) ? one("canal") : null;
  const search = one("q").trim().slice(0, 60);
  const review = one("revision") === "1";

  const supabase = await createClient();
  let request = supabase
    .from("orders")
    .select("id, number, status, channel, contact_name, guest_email, total_cents, shipping_method, created_at, needs_review, payment_method, order_items ( qty )")
    .order("created_at", { ascending: false })
    .limit(200);
  request = status ? request.eq("status", status) : request.in("status", views[view].statuses);
  if (channel) request = request.eq("channel", channel as (typeof salesChannels)[number]);
  if (review) request = request.eq("needs_review", true);
  if (search) {
    const safe = search.replace(/[%,()*]/g, " ");
    request = request.or(`number.ilike.%${safe}%,contact_name.ilike.%${safe}%,guest_email.ilike.%${safe}%,guest_phone.ilike.%${safe}%`);
  }
  const { data: orders, error } = await request;
  if (error) throw new Error(`No se pudieron leer los pedidos: ${error.message}`);
  const canCreate = user.role === "owner" || user.role === "admin" || user.role === "ventas";

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Pedidos de la tienda y los que registras de otros canales."
        actions={
          canCreate ? (
            <Button asChild size="sm">
              <Link href="/admin/pedidos/nuevo">Registrar pedido manual</Link>
            </Button>
          ) : null
        }
      />

      <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Vista
          <NativeSelect name="vista" defaultValue={view} className="w-44">
            {Object.entries(views).map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Estado
          <NativeSelect name="estado" defaultValue={status ?? ""} className="w-44">
            <option value="">Cualquiera de la vista</option>
            {orderStatuses.map((item) => (
              <option key={item} value={item}>
                {orderStatusLabels[item]}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Canal
          <NativeSelect name="canal" defaultValue={channel ?? ""} className="w-44">
            <option value="">Todos</option>
            {salesChannels.map((item) => (
              <option key={item} value={item}>
                {channelLabels[item]}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Buscar
          <Input name="q" defaultValue={search} placeholder="Número, nombre, correo o teléfono" className="h-8 w-64" />
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm">
          <input type="checkbox" name="revision" value="1" defaultChecked={review} className="size-4 accent-primary" />
          Solo para revisión
        </label>
        <Button type="submit" size="sm" variant="outline">
          Filtrar
        </Button>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Pedido</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Canal</TableHead>
            <TableHead>Entrega</TableHead>
            <TableHead className="text-right">Piezas</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(orders ?? []).length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="text-muted-foreground">
                No hay pedidos con estos filtros.
              </TableCell>
            </TableRow>
          ) : null}
          {(orders ?? []).map((order) => (
            <TableRow key={order.id}>
              <TableCell>
                <Link
                  href={`/admin/pedidos/${order.number}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {order.number}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {when.format(new Date(order.created_at))}
                </p>
              </TableCell>
              <TableCell>
                {order.contact_name}
                {order.guest_email ? (
                  <p className="text-xs text-muted-foreground">{order.guest_email}</p>
                ) : null}
              </TableCell>
              <TableCell>
                <span className="flex flex-wrap gap-1">
                  <OrderStatusBadge status={order.status} />
                  {order.needs_review ? <Badge variant="destructive">Revisar</Badge> : null}
                </span>
              </TableCell>
              <TableCell>{channelLabels[order.channel]}</TableCell>
              <TableCell>{shippingMethodLabels[order.shipping_method]}</TableCell>
              <TableCell className="text-right tabular-nums">
                {order.order_items.reduce((total, item) => total + item.qty, 0)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatPesos(order.total_cents)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
