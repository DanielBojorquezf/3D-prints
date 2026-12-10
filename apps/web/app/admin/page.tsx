import { formatPesos, orderStatusLabels, type OrderStatus } from "@impresiones/shared";
import { ArrowUpRight, CalendarDays, CalendarRange, Clock, Sun, TrendingUp } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import {
  Card,
  CardHeader,
  Meter,
  PageHeader,
  StatCard,
  Swatch,
} from "@/components/admin/ui/form-controls";
import { adminFeatures } from "@/lib/admin/features";
import { requireRole, staffRoleList } from "@/lib/auth";
import { nowMs } from "@/lib/clock";
import { getFilaments, getStockItems, stockLabel } from "@/lib/inventory/data";
import { formatHours, jobSeconds } from "@/lib/queue/plan";
import { getSalesLines } from "@/lib/reports/data";
import { periodRange, summarize } from "@/lib/reports/sales";
import { createClient } from "@/lib/supabase/server";

const activeStatuses: OrderStatus[] = ["pending_payment", "paid", "in_queue", "printing", "post_processing", "ready", "shipped"];
const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  timeZone: "America/Mexico_City",
});
const today = new Intl.DateTimeFormat("es-MX", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "America/Mexico_City",
});

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function CardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      {children}
      <ArrowUpRight className="size-3.5" aria-hidden />
    </Link>
  );
}

export default async function AdminHome() {
  const user = await requireRole(staffRoleList);
  const supabase = await createClient();
  const now = nowMs();
  const todayRange = periodRange("today", now);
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
    count(
      supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "draft"),
    ),
    adminFeatures.lab
      ? count(
          supabase
            .from("models")
            .select("id", { count: "exact", head: true })
            .or("license.in.(nc,unknown),has_third_party_ip.eq.true"),
        )
      : Promise.resolve(0),
  ]);

  const within = (range: { from: string; to: string }) => lines.filter((line) => line.paid_at >= range.from && line.paid_at < range.to);
  const sales = [
    { label: "Ventas de hoy", icon: Sun, totals: summarize(within(todayRange)) },
    { label: "Ventas de la semana", icon: CalendarDays, totals: summarize(within(week)) },
    { label: "Ventas del mes", icon: CalendarRange, totals: summarize(within(month)) },
  ];
  const monthTotals = sales[2]?.totals;
  const showMargin = Boolean(monthTotals && monthTotals.orders > 0 && monthTotals.costKnown && (user.role === "owner" || user.role === "admin"));

  const byStatus = new Map<OrderStatus, number>();
  for (const order of orders.data ?? [])
    byStatus.set(order.status, (byStatus.get(order.status) ?? 0) + 1);
  const activeOrders = (orders.data ?? []).length;
  const busiest = Math.max(1, ...activeStatuses.map((status) => byStatus.get(status) ?? 0));
  const queueRows = jobs.data ?? [];
  const queueSeconds = queueRows.reduce(
    (total, job) => total + jobSeconds({ estimatedSeconds: job.estimated_seconds }),
    0,
  );
  const queued = queueRows.filter((job) => job.status === "queued").length;
  const printing = queueRows.filter((job) => job.status === "printing").length;
  const lowFilaments = filaments.filter((filament) => filament.low);
  const lowStock = stock.filter((item) => item.low);

  const todo = [
    needsReview > 0
      ? {
          href: "/admin/pedidos?vista=todos&revision=1",
          label: plural(needsReview, "pedido para revisar", "pedidos para revisar"),
          urgent: true,
        }
      : null,
    newLeads > 0
      ? {
          href: "/admin/solicitudes",
          label: plural(newLeads, "solicitud nueva", "solicitudes nuevas"),
          urgent: false,
        }
      : null,
    drafts > 0
      ? {
          href: "/admin/productos?estado=draft",
          label: plural(drafts, "borrador de producto", "borradores de producto"),
          urgent: false,
        }
      : null,
    adminFeatures.lab && blockedModels > 0
      ? {
          href: "/admin/lab?venta=no",
          label: plural(
            blockedModels,
            "modelo sin licencia comercial",
            "modelos sin licencia comercial",
          ),
          urgent: false,
        }
      : null,
  ].filter((item): item is { href: string; label: string; urgent: boolean } => item !== null);

  return (
    <>
      <PageHeader
        title={`Hola${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`}
        description={`Hoy es ${today.format(now)}. Esto es lo que pasa en la tienda y el taller.`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/admin/calculadora">Calcular un costo</Link>
            </Button>
            <Button asChild>
              <Link href="/admin/pedidos/nuevo">Registrar pedido</Link>
            </Button>
          </>
        }
      />

      {todo.length > 0 ? (
        <ul className="mb-6 flex flex-wrap gap-2" aria-label="Pendientes">
          {todo.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="inline-flex h-8 items-center gap-2 rounded-full border bg-card px-3 text-sm hover:bg-muted"
              >
                <span
                  className={`size-1.5 rounded-full ${item.urgent ? "bg-destructive" : "bg-warning"}`}
                  aria-hidden
                />
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {sales.map((item) => (
          <li key={item.label}>
            <Link href="/admin/reportes" className="block h-full rounded-xl">
              <StatCard
                className="transition-colors hover:border-input"
                label={item.label}
                icon={item.icon}
                value={formatPesos(item.totals.salesCents)}
                hint={plural(item.totals.orders, "pedido pagado", "pedidos pagados")}
              />
            </Link>
          </li>
        ))}
        <li>
          {showMargin && monthTotals ? (
            <StatCard
              label="Margen del mes"
              icon={TrendingUp}
              value={formatPesos(monthTotals.marginCents)}
              hint={`${monthTotals.salesCents > 0 ? Math.round((monthTotals.marginCents / monthTotals.salesCents) * 100) : 0}% de ${formatPesos(monthTotals.salesCents)} vendidos`}
            />
          ) : (
            <Link href="/admin/cola" className="block h-full rounded-xl">
              <StatCard
                className="transition-colors hover:border-input"
                label="Impresión pendiente"
                icon={Clock}
                value={formatHours(queueSeconds)}
                hint={`${queued} en cola · ${printing} imprimiendo`}
              />
            </Link>
          )}
        </li>
      </ul>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Pedidos en curso"
            description={
              activeOrders === 0
                ? "Sin pedidos abiertos por ahora."
                : `${plural(activeOrders, "pedido abierto", "pedidos abiertos")}, por estado.`
            }
            action={<CardLink href="/admin/pedidos">Ver pedidos</CardLink>}
          />
          <ul className="mt-4 grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {activeStatuses.map((status) => {
              const total = byStatus.get(status) ?? 0;
              return (
                <li key={status}>
                  <Link
                    href={`/admin/pedidos?estado=${status}`}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <span className="w-36 shrink-0 truncate">{orderStatusLabels[status]}</span>
                    <Meter value={(total / busiest) * 100} className="flex-1" />
                    <span
                      className={`w-6 text-right tabular-nums ${total === 0 ? "text-muted-foreground" : "font-medium"}`}
                    >
                      {total}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader
              title="Cola de impresión"
              action={<CardLink href="/admin/cola">Ver cola</CardLink>}
            />
            <p className="mt-3 text-[28px] leading-none font-semibold tracking-tight tabular-nums">
              {formatHours(queueSeconds)}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {queued} en cola · {printing} imprimiendo
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Próximas temporadas"
              action={<CardLink href="/admin/colecciones">Ver temporadas</CardLink>}
            />
            {(seasons.data ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Sin temporadas con fecha próxima.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                {(seasons.data ?? []).map((season) => {
                  const starts = season.starts_at ? Date.parse(season.starts_at) : null;
                  const ends = season.ends_at ? Date.parse(season.ends_at) : null;
                  const upcoming = starts !== null && starts > now;
                  const days = Math.ceil(((upcoming ? starts : (ends ?? now)) - now) / 86_400_000);
                  return (
                    <li key={season.id} className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{season.name}</span>
                      <span className="text-right text-muted-foreground">
                        {upcoming && starts !== null
                          ? `empieza el ${day.format(starts)} (${plural(days, "día", "días")})`
                          : ends !== null
                            ? `termina en ${plural(days, "día", "días")}`
                            : "activa"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Filamento bajo el mínimo"
            action={
              <>
                {lowFilaments.length > 0 ? (
                  <Badge variant="warning">{lowFilaments.length}</Badge>
                ) : null}
                <CardLink href="/admin/inventario/filamentos">Ver filamentos</CardLink>
              </>
            }
          />
          {lowFilaments.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Todos los colores están arriba de su mínimo.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3 text-sm">
              {lowFilaments.map((filament) => (
                <li key={filament.id}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <Swatch hex={filament.color_hex} />
                      <span className="truncate">
                        {filament.material} {filament.color_name}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {grams.format(filament.remainingG)} g de {grams.format(filament.min_grams)} g
                    </span>
                  </div>
                  <Meter
                    className="mt-1.5"
                    tone="destructive"
                    value={
                      filament.min_grams > 0 ? (filament.remainingG / filament.min_grams) * 100 : 0
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Producto terminado bajo el mínimo"
            action={
              <>
                {lowStock.length > 0 ? <Badge variant="warning">{lowStock.length}</Badge> : null}
                <CardLink href="/admin/inventario/productos">Ver existencias</CardLink>
              </>
            }
          />
          {lowStock.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Nada por debajo de su mínimo.</p>
          ) : (
            <ul className="mt-4 flex flex-col divide-y text-sm">
              {lowStock.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 truncate">{stockLabel(item)}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    <span
                      className={
                        item.available === 0
                          ? "font-medium text-destructive"
                          : "font-medium text-foreground"
                      }
                    >
                      {item.available}
                    </span>{" "}
                    de {item.min_qty}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
