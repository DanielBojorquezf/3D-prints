import Link from "next/link";

import { ActionForm } from "@/components/admin/ops/action-form";
import { AmsSlots } from "@/components/admin/ops/ams-slots";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { requireRole, staffRoleList } from "@/lib/auth";
import { getFilaments, getReconciliationIssues, getSpools, getStockItems, stockLabel } from "@/lib/inventory/data";

import { changeSpoolState } from "./actions";

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function InventoryPage() {
  const user = await requireRole(staffRoleList);
  const canEditSpools = user.role === "owner" || user.role === "admin" || user.role === "lab";
  const [spools, filaments, stock, issues] = await Promise.all([getSpools(), getFilaments(), getStockItems(), getReconciliationIssues()]);
  const lowFilaments = filaments.filter((filament) => filament.low);
  const lowStock = stock.filter((item) => item.low);

  return (
    <>
      <PageHeader
        title="Inventario"
        description="Lo cargado en el AMS, lo que se está acabando y el cuadre del libro de movimientos."
      />

      <section className="mb-8">
        <h2 className="mb-3 font-semibold">AMS</h2>
        <AmsSlots spools={spools} />
        {canEditSpools ? (
          <Card className="mt-4 max-w-2xl">
            <CardTitle>Cargar un carrete</CardTitle>
            <ActionForm action={changeSpoolState} className="mt-3 flex-row flex-wrap items-end gap-3">
              <input type="hidden" name="status" value="open" />
              <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
                Carrete
                <NativeSelect name="spoolId" required>
                  {spools.map((spool) => (
                    <option key={spool.id} value={spool.id}>
                      {spool.filament?.color_name} · {spool.filament?.material} · {grams.format(spool.remaining_g)} g
                      {spool.ams_slot ? ` (ranura ${spool.ams_slot})` : ""}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="flex w-32 flex-col gap-1.5 text-sm font-medium">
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
              <Button type="submit" size="sm">
                Guardar ranura
              </Button>
            </ActionForm>
          </Card>
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Filamento bajo el mínimo</CardTitle>
          {lowFilaments.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Todos los colores están arriba de su mínimo.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {lowFilaments.map((filament) => (
                <li key={filament.id} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className="size-4 rounded-full border" style={{ backgroundColor: filament.color_hex }} aria-hidden />
                    {filament.material} {filament.color_name}
                  </span>
                  <span className="tabular-nums">
                    {grams.format(filament.remainingG)} g de {grams.format(filament.min_grams)} g mínimos
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin/inventario/carretes" className="mt-3 inline-block text-sm underline">
            Registrar carretes
          </Link>
        </Card>

        <Card>
          <CardTitle>Producto terminado bajo el mínimo</CardTitle>
          {lowStock.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nada por debajo de su mínimo.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {lowStock.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3">
                  <span>{stockLabel(item)}</span>
                  <span className="tabular-nums">
                    {item.available} disponibles · mínimo {item.min_qty}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin/inventario/productos" className="mt-3 inline-block text-sm underline">
            Ver producto terminado
          </Link>
        </Card>
      </div>

      <Card className="mt-6">
        <div className="flex items-center gap-2">
          <CardTitle>Cuadre del libro</CardTitle>
          <Badge variant={issues.length === 0 ? "success" : "destructive"}>
            {issues.length === 0 ? "Cuadra" : `${issues.length} diferencias`}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Compara cada saldo con la suma de sus movimientos. Una diferencia indica un cambio que no pasó por las funciones del
          inventario.
        </p>
        {issues.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {issues.map((issue) => (
              <li key={`${issue.kind}-${issue.id}`}>
                {issue.name}: saldo {String(issue.balance)}, libro {String(issue.ledger)} (diferencia {String(issue.difference)})
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </>
  );
}
