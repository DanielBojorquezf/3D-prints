import { channelLabels, formatPesos, paymentMethodLabels, type PaymentMethod, type SalesChannel } from "@impresiones/shared";

import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { catalogRoles, requireRole } from "@/lib/auth";
import { getGramsByMaterial, getSalesLines, rangeFromParams } from "@/lib/reports/data";
import { breakdown, localDate, summarize, type Breakdown } from "@/lib/reports/sales";

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");

function BreakdownTable({ title, rows, label, showCost }: { title: string; rows: Breakdown; label: (key: string) => string; showCost: boolean }) {
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Sin ventas en el periodo.</p>
      ) : (
        <Table className="mt-2">
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead className="text-right">Pedidos</TableHead>
              <TableHead className="text-right">Piezas</TableHead>
              <TableHead className="text-right">Venta</TableHead>
              {showCost ? <TableHead className="text-right">Costo</TableHead> : null}
              {showCost ? <TableHead className="text-right">Margen</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key}>
                <TableCell>{label(row.key)}</TableCell>
                <TableCell className="text-right tabular-nums">{row.totals.orders}</TableCell>
                <TableCell className="text-right tabular-nums">{row.totals.pieces}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPesos(row.totals.salesCents)}</TableCell>
                {showCost ? <TableCell className="text-right tabular-nums">{formatPesos(row.totals.costCents)}</TableCell> : null}
                {showCost ? (
                  <TableCell className="text-right tabular-nums">
                    {formatPesos(row.totals.marginCents)} <span className="text-muted-foreground">({pct(row.totals.marginCents, row.totals.salesCents)})</span>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reportes">) {
  await requireRole(catalogRoles);
  const range = rangeFromParams(await searchParams);
  const [lines, materials] = await Promise.all([getSalesLines(range.from, range.to), getGramsByMaterial(range.from, range.to)]);
  const totals = summarize(lines);
  const showCost = lines.length > 0 && totals.costKnown;
  const csvHref = `/admin/reportes/csv?desde=${range.fromDate}&hasta=${range.toDate}`;

  return (
    <>
      <PageHeader
        title="Ventas y reportes"
        description="Pedidos pagados del periodo (fecha de pago, hora del centro de México). Excluye pendientes, vencidos, cancelados y reembolsados."
        actions={
          <Button asChild size="sm" variant="outline">
            <a href={csvHref}>Descargar CSV</a>
          </Button>
        }
      />
      <form className="mb-6 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Desde
          <Input type="date" name="desde" defaultValue={range.fromDate} className="h-8" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Hasta
          <Input type="date" name="hasta" defaultValue={range.toDate} className="h-8" />
        </label>
        <Button type="submit" size="sm" variant="outline">
          Ver periodo
        </Button>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-3xl font-semibold tabular-nums">{formatPesos(totals.salesCents)}</p>
          <p className="text-sm text-muted-foreground">en artículos ({totals.orders} pedidos)</p>
        </Card>
        <Card>
          <p className="text-3xl font-semibold tabular-nums">{totals.pieces}</p>
          <p className="text-sm text-muted-foreground">piezas vendidas</p>
        </Card>
        {showCost ? (
          <>
            <Card>
              <p className="text-3xl font-semibold tabular-nums">{formatPesos(totals.costCents)}</p>
              <p className="text-sm text-muted-foreground">costo calculado</p>
            </Card>
            <Card>
              <p className="text-3xl font-semibold tabular-nums">{formatPesos(totals.marginCents)}</p>
              <p className="text-sm text-muted-foreground">margen ({pct(totals.marginCents, totals.salesCents)})</p>
            </Card>
          </>
        ) : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <BreakdownTable title="Por canal" rows={breakdown(lines, (line) => line.channel)} label={(key) => channelLabels[key as SalesChannel] ?? key} showCost={showCost} />
        <BreakdownTable
          title="Por método de pago"
          rows={breakdown(lines, (line) => line.payment_method ?? "manual")}
          label={(key) => paymentMethodLabels[key as PaymentMethod] ?? key}
          showCost={showCost}
        />
        <BreakdownTable title="Por producto" rows={breakdown(lines, (line) => `${line.product_name} · ${line.variant_name}`)} label={(key) => key} showCost={showCost} />
        <BreakdownTable
          title="Por día"
          rows={breakdown(lines, (line) => localDate(line.paid_at)).sort((a, b) => a.key.localeCompare(b.key))}
          label={(key) => key}
          showCost={showCost}
        />
        <Card>
          <CardTitle>Filamento consumido por material</CardTitle>
          {materials.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Sin impresiones registradas en el periodo.</p>
          ) : (
            <Table className="mt-2">
              <TableHeader>
                <TableRow>
                  <TableHead>Material</TableHead>
                  <TableHead className="text-right">Impresiones</TableHead>
                  <TableHead className="text-right">Merma por fallas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {materials.map((row) => (
                  <TableRow key={row.material}>
                    <TableCell>{row.material}</TableCell>
                    <TableCell className="text-right tabular-nums">{grams.format(row.used)} g</TableCell>
                    <TableCell className="text-right tabular-nums">{grams.format(row.waste)} g</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
