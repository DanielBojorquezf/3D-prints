import Link from "next/link";

import { ActionForm } from "@/components/admin/ops/action-form";
import { AmsSlots } from "@/components/admin/ops/ams-slots";
import { OrderStatusBadge } from "@/components/admin/ops/order-status-badge";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { requireRole, staffRoleList } from "@/lib/auth";
import { daysAgoIso } from "@/lib/clock";
import { getSpools, getStockItems, stockLabel, type SpoolRow } from "@/lib/inventory/data";
import { formatHours, groupQueue, jobSeconds, parseJobColors, type JobColor } from "@/lib/queue/plan";
import { createClient } from "@/lib/supabase/server";

import { finishPrintJob, queueStockPrint, setJobPriority, startPrintJob } from "./actions";

const when = new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short", timeZone: "America/Mexico_City" });

function Swatches({ colors, missing = [] }: { colors: JobColor[]; missing?: string[] }) {
  if (colors.length === 0) return <span className="text-xs text-muted-foreground">Colores sin definir</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {colors.map((color) => (
        <span
          key={color.color_name}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${missing.includes(color.color_name) ? "border-destructive text-destructive" : ""}`}
        >
          <span className="size-3 rounded-full border" style={{ backgroundColor: color.color_hex ?? "#ccc" }} aria-hidden />
          {color.color_name}
          {color.grams ? ` · ${color.grams} g` : ""}
          {missing.includes(color.color_name) ? " (no cargado)" : ""}
        </span>
      ))}
    </span>
  );
}

function GramsFields({ spools, colors }: { spools: SpoolRow[]; colors: JobColor[] }) {
  const loaded = spools.filter((spool) => spool.ams_slot !== null).sort((a, b) => (a.ams_slot ?? 0) - (b.ams_slot ?? 0));
  const shelf = spools.filter((spool) => spool.ams_slot === null);
  const expected = (spool: SpoolRow) =>
    colors.find((color) => color.color_name.toLowerCase() === spool.filament?.color_name.toLowerCase())?.grams;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {loaded.map((spool) => (
        <label key={spool.id} className="flex items-center gap-2 text-xs">
          <span className="size-3 shrink-0 rounded-full border" style={{ backgroundColor: spool.filament?.color_hex }} aria-hidden />
          <span className="w-28 truncate">
            R{spool.ams_slot} {spool.filament?.color_name}
          </span>
          <Input name={`g_${spool.id}`} type="number" step="0.1" min={0} placeholder={expected(spool) ? String(expected(spool)) : "0"} className="h-7 w-20" aria-label={`Gramos de ${spool.filament?.color_name}`} />
          <span>g</span>
        </label>
      ))}
      {shelf.length > 0 ? (
        <details className="text-xs sm:col-span-2">
          <summary className="cursor-pointer text-muted-foreground">Carretes fuera del AMS</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {shelf.map((spool) => (
              <label key={spool.id} className="flex items-center gap-2">
                <span className="size-3 shrink-0 rounded-full border" style={{ backgroundColor: spool.filament?.color_hex }} aria-hidden />
                <span className="w-28 truncate">{spool.filament?.color_name}</span>
                <Input name={`g_${spool.id}`} type="number" step="0.1" min={0} placeholder="0" className="h-7 w-20" aria-label={`Gramos de ${spool.filament?.color_name}`} />
                <span>g</span>
              </label>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function QueuePage() {
  await requireRole(staffRoleList);
  const supabase = await createClient();
  const since = daysAgoIso(3);
  const [{ data: jobs, error }, spools, stock] = await Promise.all([
    supabase
      .from("print_jobs")
      .select("id, title, qty, status, priority, estimated_seconds, colors, notes, failure_reason, grams_used, created_at, started_at, finished_at, order_id, orders ( number, status, contact_name )")
      .or(`status.in.(queued,printing),finished_at.gte.${since}`)
      .order("priority", { ascending: false })
      .order("created_at"),
    getSpools(),
    getStockItems(),
  ]);
  if (error) throw new Error(`No se pudo leer la cola: ${error.message}`);

  const rows = (jobs ?? []).map((job) => ({
    ...job,
    priority: job.priority,
    createdAt: job.created_at,
    estimatedSeconds: job.estimated_seconds,
    colors: parseJobColors(job.colors),
  }));
  const queued = rows.filter((job) => job.status === "queued");
  const printing = rows.filter((job) => job.status === "printing");
  const finished = rows
    .filter((job) => job.status === "done" || job.status === "failed")
    .sort((a, b) => (b.finished_at ?? "").localeCompare(a.finished_at ?? ""))
    .slice(0, 15);

  const loaded = spools.filter((spool) => spool.ams_slot !== null).map((spool) => spool.filament?.color_name ?? "");
  const groups = groupQueue(queued, loaded);
  const pendingSeconds = [...queued, ...printing].reduce((total, job) => total + jobSeconds(job), 0);
  const needed = [...new Set(queued.flatMap((job) => job.colors.map((color) => color.color_name)))];
  const missing = needed.filter((name) => !loaded.some((have) => have.toLowerCase() === name.toLowerCase()));

  return (
    <>
      <PageHeader
        title="Cola de impresión"
        description="Lo que falta imprimir agrupado por colores para cambiar carretes lo menos posible. Al terminar, anota los gramos por carrete."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-3xl font-semibold tabular-nums">{formatHours(pendingSeconds)}</p>
          <p className="text-sm text-muted-foreground">de impresión pendiente ({queued.length + printing.length} trabajos)</p>
        </Card>
        <Card>
          <p className="text-3xl font-semibold tabular-nums">{needed.length}</p>
          <p className="text-sm text-muted-foreground">colores que pide la cola</p>
        </Card>
        <Card>
          <p className="text-3xl font-semibold tabular-nums">{missing.length}</p>
          <p className="text-sm text-muted-foreground">{missing.length === 0 ? "Todo lo necesario está cargado" : `sin cargar: ${missing.join(", ")}`}</p>
        </Card>
      </div>

      <section className="mb-8">
        <h2 className="mb-3 font-semibold">AMS ahora</h2>
        <AmsSlots spools={spools} highlight={needed.map((name) => name.toLowerCase())} />
        <Link href="/admin/inventario" className="mt-2 inline-block text-sm underline">
          Cambiar carretes
        </Link>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section>
          <h2 className="mb-3 font-semibold">Imprimiendo</h2>
          {printing.length === 0 ? <p className="text-sm text-muted-foreground">La impresora está libre.</p> : null}
          <ul className="flex flex-col gap-3">
            {printing.map((job) => (
              <li key={job.id} className="rounded-xl border border-primary bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {job.qty} × {job.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {job.orders ? `${job.orders.number} · ${job.orders.contact_name}` : "Para existencias"}
                      {job.started_at ? ` · empezó ${when.format(new Date(job.started_at))}` : ""} · {formatHours(jobSeconds(job))}
                    </p>
                  </div>
                  <Swatches colors={job.colors} />
                </div>
                <ActionForm action={finishPrintJob} className="mt-3 gap-3 border-t pt-3">
                  <input type="hidden" name="jobId" value={job.id} />
                  <p className="text-xs font-medium">Gramos usados por carrete (modelo + purga)</p>
                  <GramsFields spools={spools} colors={job.colors} />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" name="status" value="done" size="sm">
                      Marcar terminada
                    </Button>
                    <Input name="failureReason" placeholder="Si falló: qué pasó" className="h-8 max-w-64" />
                    <Button type="submit" name="status" value="failed" size="sm" variant="outline">
                      Marcar fallida
                    </Button>
                  </div>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-3 font-semibold">En cola</h2>
          {groups.length === 0 ? <p className="text-sm text-muted-foreground">No hay nada en cola.</p> : null}
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.key || "sin-color"} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Swatches colors={group.colors} missing={group.missing} />
                  <span className="text-xs text-muted-foreground">
                    {group.jobs.length} {group.jobs.length === 1 ? "trabajo" : "trabajos"} · {formatHours(group.seconds)}
                    {group.missing.length === 0 ? " · listo para imprimir" : ""}
                  </span>
                </div>
                <ul className="mt-3 divide-y">
                  {group.jobs.map((job) => (
                    <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {job.qty} × {job.title}
                        </p>
                        <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                          {job.orders ? (
                            <>
                              <Link href={`/admin/pedidos/${job.orders.number}`} className="underline">
                                {job.orders.number}
                              </Link>
                              <OrderStatusBadge status={job.orders.status} />
                            </>
                          ) : (
                            "Para existencias"
                          )}
                          · {formatHours(jobSeconds(job))}
                          {job.notes ? ` · ${job.notes}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <ActionForm action={setJobPriority} className="flex-row items-center gap-1">
                          <input type="hidden" name="jobId" value={job.id} />
                          <Input name="priority" type="number" defaultValue={job.priority} className="h-7 w-14" aria-label="Prioridad" />
                          <Button type="submit" size="xs" variant="ghost">
                            Guardar prioridad
                          </Button>
                        </ActionForm>
                        <ActionForm action={startPrintJob}>
                          <input type="hidden" name="jobId" value={job.id} />
                          <Button type="submit" size="xs">
                            Empezar impresión
                          </Button>
                        </ActionForm>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <Card className="mt-6">
            <CardTitle>Imprimir para existencias</CardTitle>
            <ActionForm action={queueStockPrint} className="mt-3 flex-row flex-wrap items-end gap-2">
              <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
                Producto
                <NativeSelect name="stockItemId" required>
                  {stock.map((item) => (
                    <option key={item.id} value={item.id}>
                      {stockLabel(item)} ({item.available} disponibles)
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="flex w-20 flex-col gap-1.5 text-sm font-medium">
                Piezas
                <Input name="qty" type="number" min={1} defaultValue={1} className="h-8" />
              </label>
              <label className="flex w-24 flex-col gap-1.5 text-sm font-medium">
                Horas
                <Input name="hours" type="number" min={0} step="0.1" placeholder="1" className="h-8" />
              </label>
              <Button type="submit" size="sm">
                Agregar a la cola
              </Button>
            </ActionForm>
          </Card>
        </section>
      </div>

      {finished.length > 0 ? (
        <section className="mt-8">
          <h2 className="mb-3 font-semibold">Terminadas en los últimos 3 días</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {finished.map((job) => (
              <li key={job.id} className="flex flex-wrap items-center gap-2">
                <Badge variant={job.status === "done" ? "success" : "destructive"}>{job.status === "done" ? "Terminada" : "Falló"}</Badge>
                {job.qty} × {job.title}
                <span className="text-muted-foreground">
                  · {Number(job.grams_used)} g · {job.finished_at ? when.format(new Date(job.finished_at)) : ""}
                  {job.failure_reason ? ` · ${job.failure_reason}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
