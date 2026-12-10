import { Boxes, Droplet, Scale, Weight } from "lucide-react";
import Link from "next/link";

import { ActionForm } from "@/components/admin/ops/action-form";
import { AmsSlots } from "@/components/admin/ops/ams-slots";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import {
  Card,
  CardHeader,
  Meter,
  NativeSelect,
  PageHeader,
  StatCard,
  Swatch,
} from "@/components/admin/ui/form-controls";
import { requireRole, staffRoleList } from "@/lib/auth";
import { getFilaments, getReconciliationIssues, getSpools, getStockItems, stockLabel } from "@/lib/inventory/data";

import { changeSpoolState } from "./actions";

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });
const kilos = new Intl.NumberFormat("es-MX", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function InventoryPage() {
  const user = await requireRole(staffRoleList);
  const canEditSpools = user.role === "owner" || user.role === "admin" || user.role === "lab";
  const [spools, filaments, stock, issues] = await Promise.all([getSpools(), getFilaments(), getStockItems(), getReconciliationIssues()]);
  const lowFilaments = filaments.filter((filament) => filament.low);
  const lowStock = stock.filter((item) => item.low);

  const totalGrams = filaments.reduce((total, filament) => total + filament.remainingG, 0);
  const activeSpools = spools.filter((spool) => spool.status !== "empty").length;
  const piecesOnHand = stock.reduce((total, item) => total + item.qty_on_hand, 0);

  return (
    <>
      <PageHeader
        title="Inventario"
        description="Lo cargado en el AMS, lo que se está acabando y el cuadre del libro de movimientos."
      />

      <ul className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li>
          <StatCard
            label="Filamento disponible"
            icon={Weight}
            value={`${kilos.format(totalGrams / 1000)} kg`}
            hint={`En ${activeSpools} ${activeSpools === 1 ? "carrete" : "carretes"} con material`}
          />
        </li>
        <li>
          <StatCard
            label="Colores bajo el mínimo"
            icon={Droplet}
            tone={lowFilaments.length > 0 ? "warning" : "default"}
            value={lowFilaments.length}
            hint={`De ${filaments.length} colores en el catálogo`}
          />
        </li>
        <li>
          <StatCard
            label="Piezas terminadas"
            icon={Boxes}
            value={piecesOnHand}
            hint={`${lowStock.length} ${lowStock.length === 1 ? "producto bajo" : "productos bajo"} el mínimo`}
          />
        </li>
        <li>
          <StatCard
            label="Cuadre del libro"
            icon={Scale}
            tone={issues.length === 0 ? "success" : "destructive"}
            value={issues.length === 0 ? "Cuadra" : issues.length}
            hint={
              issues.length === 0
                ? "Saldos iguales a sus movimientos"
                : "Diferencias entre saldo y movimientos"
            }
          />
        </li>
      </ul>

      <section className="mb-8" aria-labelledby="ams-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ams-title" className="text-[15px] font-semibold">
            Cargado en el AMS
          </h2>
          <p className="text-sm text-muted-foreground">4 ranuras · un color por ranura</p>
        </div>
        <AmsSlots spools={spools} />
        {canEditSpools ? (
          <Card className="mt-3">
            <ActionForm action={changeSpoolState} className="flex-row flex-wrap items-end gap-3">
              <input type="hidden" name="status" value="open" />
              <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-medium">
                Cargar un carrete
                <NativeSelect name="spoolId" required>
                  {spools.map((spool) => (
                    <option key={spool.id} value={spool.id}>
                      {spool.filament?.color_name} · {spool.filament?.material} · {grams.format(spool.remaining_g)} g
                      {spool.ams_slot ? ` (ranura ${spool.ams_slot})` : ""}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="flex w-40 flex-col gap-1.5 text-sm font-medium">
                Ranura
                <NativeSelect name="amsSlot" defaultValue="1">
                  {[1, 2, 3, 4].map((slot) => (
                    <option key={slot} value={slot}>
                      Ranura {slot}
                    </option>
                  ))}
                  <option value="">Sacar del AMS</option>
                </NativeSelect>
              </label>
              <Button type="submit">Guardar ranura</Button>
            </ActionForm>
          </Card>
        ) : null}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Filamento bajo el mínimo"
            action={
              <Button variant="outline" size="sm" asChild>
                <Link href="/admin/inventario/carretes">Registrar carretes</Link>
              </Button>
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
                      mínimos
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
              <Button variant="outline" size="sm" asChild>
                <Link href="/admin/inventario/productos">Ver producto terminado</Link>
              </Button>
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
                    disponibles · mínimo {item.min_qty}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {issues.length > 0 ? (
        <Card className="mt-4">
          <CardHeader
            title="Cuadre del libro"
            description="Compara cada saldo con la suma de sus movimientos. Una diferencia indica un cambio que no pasó por las funciones del inventario."
            action={
              <Badge variant={issues.length === 0 ? "success" : "destructive"}>
                {issues.length === 0 ? "Cuadra" : `${issues.length} diferencias`}
              </Badge>
            }
          />
          {issues.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1 text-sm">
              {issues.map((issue) => (
                <li key={`${issue.kind}-${issue.id}`}>
                  {issue.name}: saldo {String(issue.balance)}, libro {String(issue.ledger)}{" "}
                  (diferencia {String(issue.difference)})
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
