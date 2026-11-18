import { formatPesos, orderStatusLabels, type OrderStatus } from "@impresiones/shared";
import Link from "next/link";

import { Badge } from "@/components/admin/ui/badge";
import { Card, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { requireRole, staffRoleList } from "@/lib/auth";
import { nowMs } from "@/lib/clock";
import { getFilaments, getStockItems, stockLabel } from "@/lib/inventory/data";
import { formatHours, jobSeconds } from "@/lib/queue/plan";
import { getSalesLines } from "@/lib/reports/data";
import { periodRange, summarize } from "@/lib/reports/sales";
import { createClient } from "@/lib/supabase/server";

const activeStatuses: OrderStatus[] = ["pending_payment", "paid", "in_queue", "printing", "post_processing", "ready", "shipped"];
const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" });

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function AdminHome() {
  const user = await requireRole(staffRoleList);
  const supabase = await createClient();
  const now = nowMs();
  const today = periodRange("today", now);
  const week = periodRange("week", now);
  const month = periodRange("month", now);
  const from = week.from < month.from ? week.from : month.from;
  const nowIso = new Date(now).toISOString();

  const count = async (promise: PromiseLike<{ count: number | null }>) => (await promise).count ?? 0;
  const [lines, orders, jobs, filaments, stock, seasons, needsReview, newLeads, drafts, blockedModels] = await Promise.all([
    getSalesLines(from, month.to > week.to ? month.to : week.to),
    supabase.from("orders").select("status").in("status", activeStatuses).limit(2000),
    supabase.from("print_jobs").select("status, estimated_seconds").in("status", ["queued", "printing"]),
    getFilaments(),
    getStockItems(),
    supabase
      .from("collections")
      .select("id, name, starts_at, ends_at")
      .eq("is_visible", true)
      .or(`starts_at.gte.${nowIso},ends_at.gte.${nowIso}`)
      .order("starts_at", { ascending: true, nullsFirst: false })
      .limit(4),
    count(supabase.from("orders").select("id", { count: "exact", head: true }).eq("needs_review", true)),
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "new")),
    count(supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "draft")),
    count(
      supabase
        .from("models")
        .select("id", { count: "exact", head: true })
        .or("license.in.(nc,unknown),has_third_party_ip.eq.true"),
    ),
  ]);

  const within = (range: { from: string; to: string }) => lines.filter((line) => line.paid_at >= range.from && line.paid_at < range.to);
  const sales = [
    { label: "Hoy", totals: summarize(within(today)) },
    { label: "Esta semana", totals: summarize(within(week)) },
    { label: "Este mes", totals: summarize(within(month)) },
  ];
  const monthTotals = sales[2]?.totals;
  const showMargin = Boolean(monthTotals && monthTotals.orders > 0 && monthTotals.costKnown && (user.role === "owner" || user.role === "admin"));

  const byStatus = new Map<OrderStatus, number>();
  for (const order of orders.data ?? []) byStatus.set(order.status, (byStatus.get(order.status) ?? 0) + 1);
  const queueRows = jobs.data ?? [];
  const queueSeconds = queueRows.reduce((total, job) => total + jobSeconds({ estimatedSeconds: job.estimated_seconds }), 0);
  const lowFilaments = filaments.filter((filament) => filament.low);
  const lowStock = stock.filter((item) => item.low);

  return (
    <>
      <PageHeader
        title={`Hola${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`}
        description="Lo que está pasando en la tienda y el taller."
      />

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {sales.map((item) => (
          <li key={item.label}>
            <Link href="/admin/reportes" className="block">
              <Card className="transition-colors hover:bg-muted/50">
                <p className="text-3xl font-semibold tabular-nums">{formatPesos(item.totals.salesCents)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Ventas {item.label.toLowerCase()} · {item.totals.orders} {item.totals.orders === 1 ? "pedido" : "pedidos"}
                </p>
              </Card>
            </Link>
          </li>
        ))}
        <li>
          <Card>
            {showMargin && monthTotals ? (
              <>
                <p className="text-3xl font-semibold tabular-nums">{formatPesos(monthTotals.marginCents)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Margen del mes ({monthTotals.salesCents > 0 ? Math.round((monthTotals.marginCents / monthTotals.salesCents) * 100) : 0}% sobre{" "}
                  {formatPesos(monthTotals.salesCents)})
                </p>
              </>
            ) : (
              <>
                <p className="text-3xl font-semibold tabular-nums">{formatHours(queueSeconds)}</p>
                <p className="mt-1 text-sm text-muted-foreground">de impresión pendiente</p>
              </>
            )}
          </Card>
        </li>
      </ul>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardTitle>Pedidos por estado</CardTitle>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm">
            {activeStatuses.map((status) => (
              <li key={status}>
                <Link href={`/admin/pedidos?estado=${status}`} className="flex justify-between hover:underline">
                  <span>{orderStatusLabels[status]}</span>
                  <span className="tabular-nums">{byStatus.get(status) ?? 0}</span>
                </Link>
              </li>
            ))}
          </ul>
          {needsReview > 0 ? (
            <Link href="/admin/pedidos?vista=todos&revision=1" className="mt-3 inline-flex">
              <Badge variant="destructive">
                {needsReview} {needsReview === 1 ? "pedido para revisar" : "pedidos para revisar"}
              </Badge>
            </Link>
          ) : null}
        </Card>

        <Card>
          <CardTitle>Cola de impresión</CardTitle>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{formatHours(queueSeconds)}</p>
          <p className="text-sm text-muted-foreground">
            {queueRows.filter((job) => job.status === "queued").length} en cola ·{" "}
            {queueRows.filter((job) => job.status === "printing").length} imprimiendo
          </p>
          <Link href="/admin/cola" className="mt-3 inline-block text-sm underline">
            Ver cola
          </Link>
        </Card>

        <Card>
          <CardTitle>Próximas temporadas</CardTitle>
          {(seasons.data ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Sin temporadas con fecha próxima.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {(seasons.data ?? []).map((season) => {
                const starts = season.starts_at ? Date.parse(season.starts_at) : null;
                const ends = season.ends_at ? Date.parse(season.ends_at) : null;
                const upcoming = starts !== null && starts > now;
                const days = Math.ceil(((upcoming ? starts : (ends ?? now)) - now) / 86_400_000);
                return (
                  <li key={season.id} className="flex justify-between gap-2">
                    <span>{season.name}</span>
                    <span className="text-muted-foreground">
                      {upcoming && starts !== null
                        ? `empieza el ${day.format(starts)} (${days} ${days === 1 ? "día" : "días"})`
                        : ends !== null
                          ? `termina en ${days} ${days === 1 ? "día" : "días"}`
                          : "activa"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href="/admin/colecciones" className="mt-3 inline-block text-sm underline">
            Ver temporadas
          </Link>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Filamento bajo el mínimo</CardTitle>
          {lowFilaments.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Todos los colores están arriba de su mínimo.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {lowFilaments.map((filament) => (
                <li key={filament.id} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="size-3 rounded-full border" style={{ backgroundColor: filament.color_hex }} aria-hidden />
                    {filament.material} {filament.color_name}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {grams.format(filament.remainingG)} / {grams.format(filament.min_grams)} g
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle>Producto terminado bajo el mínimo</CardTitle>
          {lowStock.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nada por debajo de su mínimo.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {lowStock.map((item) => (
                <li key={item.id} className="flex justify-between gap-2">
                  <span>{stockLabel(item)}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {item.available} / {item.min_qty}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <li>
          <Link href="/admin/solicitudes" className="underline">
            {newLeads} {newLeads === 1 ? "solicitud nueva" : "solicitudes nuevas"}
          </Link>
        </li>
        <li>
          <Link href="/admin/productos?estado=draft" className="underline">
            {drafts} {drafts === 1 ? "borrador" : "borradores"} de producto
          </Link>
        </li>
        <li>
          <Link href="/admin/lab?venta=no" className="underline">
            {blockedModels} {blockedModels === 1 ? "modelo sin licencia comercial" : "modelos sin licencia comercial"}
          </Link>
        </li>
      </ul>
    </>
  );
}
