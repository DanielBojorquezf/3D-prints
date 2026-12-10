import { formatPesos, spoolCostPerGramCents, spoolStatusLabels } from "@impresiones/shared";

import { ActionForm } from "@/components/admin/ops/action-form";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import Link from "next/link";

import {
  Card,
  CardHeader,
  Meter,
  NativeSelect,
  PageHeader,
  Swatch,
} from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { requireRole, staffRoleList } from "@/lib/auth";
import { todayInMexico } from "@/lib/clock";
import { getFilaments, getSpools } from "@/lib/inventory/data";

import { changeSpoolState, registerSpool, weighSpool } from "../actions";

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
const day = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" });

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function SpoolsPage({ searchParams }: PageProps<"/admin/inventario/carretes">) {
  const user = await requireRole(staffRoleList);
  const canEdit = user.role === "owner" || user.role === "admin" || user.role === "lab";
  const showEmpty = (await searchParams).vacios === "1";
  const [spools, filaments] = await Promise.all([getSpools(showEmpty), getFilaments()]);
  const today = todayInMexico();

  return (
    <>
      <PageHeader
        title="Carretes"
        description="Cada rollo físico con su costo real. Pésalo de vez en cuando: el pesaje corrige el saldo con un movimiento de ajuste."
        actions={
          <Button variant="outline" asChild>
            <Link
              href={
                showEmpty ? "/admin/inventario/carretes" : "/admin/inventario/carretes?vacios=1"
              }
            >
              {showEmpty ? "Ocultar vacíos" : "Ver también vacíos"}
            </Link>
          </Button>
        }
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Filamento</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Restante</TableHead>
            <TableHead className="text-right">Costo por 100 g</TableHead>
            <TableHead>Comprado</TableHead>
            {canEdit ? <TableHead>Acciones</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {spools.map((spool) => (
            <TableRow key={spool.id} className="align-top">
              <TableCell>
                <span className="flex items-center gap-2">
                  <Swatch hex={spool.filament?.color_hex} className="size-4" />
                  {spool.filament?.material} {spool.filament?.color_name}
                </span>
                {spool.note ? (
                  <span className="mt-0.5 block pl-6 text-xs text-muted-foreground">
                    {spool.note}
                  </span>
                ) : null}
              </TableCell>
              <TableCell>
                <span className="flex flex-wrap gap-1">
                  <Badge variant={spool.status === "empty" ? "outline" : "secondary"}>
                    {spoolStatusLabels[spool.status]}
                  </Badge>
                  {spool.ams_slot ? <Badge>Ranura {spool.ams_slot}</Badge> : null}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <span className="font-medium">{grams.format(spool.remaining_g)} g</span>{" "}
                <span className="text-muted-foreground">de {grams.format(spool.initial_g)} g</span>
                <Meter
                  className="mt-1.5 ml-auto w-28"
                  value={spool.initial_g > 0 ? (spool.remaining_g / spool.initial_g) * 100 : 0}
                  tone={
                    spool.status !== "empty" && spool.remaining_g < 150 ? "destructive" : "default"
                  }
                />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatPesos(
                  Math.round(
                    spoolCostPerGramCents(spool.purchase_cost_cents, spool.initial_g) * 100,
                  ),
                )}
              </TableCell>
              <TableCell>{day.format(new Date(spool.purchased_at))}</TableCell>
              {canEdit ? (
                <TableCell>
                  {spool.status !== "empty" ? (
                    <div className="flex flex-col gap-2">
                      <ActionForm
                        action={weighSpool}
                        className="flex-row flex-wrap items-center gap-2"
                      >
                        <input type="hidden" name="spoolId" value={spool.id} />
                        <Input
                          name="remainingG"
                          type="number"
                          step="0.1"
                          min={0}
                          placeholder="Gramos"
                          className="h-8 w-24"
                          aria-label="Gramos restantes"
                          required
                        />
                        <Button type="submit" size="xs" variant="outline">
                          Guardar pesaje
                        </Button>
                      </ActionForm>
                      <ActionForm
                        action={changeSpoolState}
                        confirm="¿Marcar el carrete como vacío? Su saldo pasa a 0 g."
                      >
                        <input type="hidden" name="spoolId" value={spool.id} />
                        <input type="hidden" name="status" value="empty" />
                        <input type="hidden" name="amsSlot" value="" />
                        <div>
                          <Button type="submit" size="xs" variant="ghost">
                            Marcar vacío
                          </Button>
                        </div>
                      </ActionForm>
                    </div>
                  ) : null}
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {canEdit ? (
        <Card className="mt-6 max-w-3xl">
          <CardHeader
            title="Registrar compra de carrete"
            description="El costo pagado entre los gramos da el costo real por gramo de ese carrete."
          />
          <ActionForm action={registerSpool} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2">
              Filamento
              <NativeSelect name="filamentId" required>
                {filaments.map((filament) => (
                  <option key={filament.id} value={filament.id}>
                    {filament.material} {filament.color_name} · {filament.brand} {filament.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Gramos del carrete
              <Input name="initialG" type="number" defaultValue={1000} required />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Costo pagado (pesos)
              <Input name="cost" placeholder="399" required />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Fecha de compra
              <Input name="purchasedAt" type="date" defaultValue={today} required />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Nota
              <Input name="note" placeholder="Proveedor, lote" />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit">Registrar carrete</Button>
            </div>
          </ActionForm>
        </Card>
      ) : null}
    </>
  );
}
