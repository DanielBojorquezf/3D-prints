import { filamentMaterials, formatPesos } from "@impresiones/shared";
import { ChevronRight } from "lucide-react";

import { ActionForm } from "@/components/admin/ops/action-form";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import {
  Card,
  CardHeader,
  Checkbox,
  NativeSelect,
  PageHeader,
  Swatch,
} from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { requireRole, staffRoleList } from "@/lib/auth";
import { getFilaments, type FilamentRow } from "@/lib/inventory/data";

import { archiveFilament, saveFilament } from "../actions";

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

function FilamentFields({ filament }: { filament?: FilamentRow }) {
  return (
    <>
      {filament ? <input type="hidden" name="id" value={filament.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Material
          <NativeSelect name="material" defaultValue={filament?.material ?? "PLA"}>
            {filamentMaterials.map((material) => (
              <option key={material}>{material}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Marca
          <Input name="brand" defaultValue={filament?.brand ?? "Bambu Lab"} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Línea
          <Input name="name" defaultValue={filament?.name ?? "PLA Basic"} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Color
          <Input name="colorName" defaultValue={filament?.color_name} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Hex
          <Input name="colorHex" defaultValue={filament?.color_hex ?? "#"} pattern="#[0-9A-Fa-f]{6}" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Densidad (g/cm³)
          <Input name="densityGCm3" type="number" step="0.01" defaultValue={filament?.density_g_cm3 ?? 1.24} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Costo por kg (pesos)
          <Input name="costPerKg" defaultValue={filament ? (filament.cost_per_kg_cents / 100).toFixed(2) : ""} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Mínimo (g)
          <Input name="minGrams" type="number" defaultValue={filament?.min_grams ?? 300} required />
        </label>
      </div>
      <Checkbox
        name="isAvailableForCustomers"
        defaultChecked={filament?.is_available_for_customers ?? true}
        label="Mostrar como color para clientes cuando haya existencias"
      />
    </>
  );
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function FilamentsPage() {
  const user = await requireRole(staffRoleList);
  const canEdit = user.role === "owner" || user.role === "admin" || user.role === "lab";
  const filaments = await getFilaments(true);

  return (
    <>
      <PageHeader
        title="Filamentos"
        description="Catálogo de tipos y colores. Los gramos salen de los carretes; las muestras de la tienda usan los colores visibles con existencias."
      />
      <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(27_26_25/0.04)]">
        {filaments.map((filament) => (
          <li key={filament.id}>
            <details className="group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 -outline-offset-2 hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden
                />
                <Swatch hex={filament.color_hex} className="size-6" />
                <span className="font-medium">
                  {filament.material} {filament.color_name}
                </span>
                <span className="text-sm text-muted-foreground">
                  {filament.brand} {filament.name} · {formatPesos(filament.cost_per_kg_cents)}/kg
                </span>
                <span className="ml-auto flex items-center gap-2 text-sm tabular-nums">
                  {grams.format(filament.remainingG)} g en {filament.spoolCount} {filament.spoolCount === 1 ? "carrete" : "carretes"}
                  {filament.archived_at ? <Badge variant="outline">Archivado</Badge> : null}
                  {filament.low ? <Badge variant="warning">Bajo el mínimo</Badge> : null}
                  {filament.is_available_for_customers && !filament.archived_at ? <Badge variant="secondary">Visible</Badge> : null}
                </span>
              </summary>
              {canEdit ? (
                <div className="flex flex-col gap-4 border-t bg-muted/30 px-4 py-4">
                  <ActionForm action={saveFilament} className="gap-3">
                    <FilamentFields filament={filament} />
                    <div>
                      <Button type="submit" size="sm">
                        Guardar filamento
                      </Button>
                    </div>
                  </ActionForm>
                  <ActionForm action={archiveFilament}>
                    <input type="hidden" name="id" value={filament.id} />
                    {filament.archived_at ? <input type="hidden" name="restore" value="1" /> : null}
                    <div>
                      <Button type="submit" size="sm" variant="outline">
                        {filament.archived_at ? "Restaurar filamento" : "Archivar filamento"}
                      </Button>
                    </div>
                  </ActionForm>
                </div>
              ) : null}
            </details>
          </li>
        ))}
      </ul>
      {canEdit ? (
        <Card className="mt-6">
          <CardHeader
            title="Agregar filamento"
            description="Un tipo y color del catálogo. Los gramos se registran después, carrete por carrete."
          />
          <ActionForm action={saveFilament} className="mt-4 gap-3">
            <FilamentFields />
            <div>
              <Button type="submit">Agregar filamento</Button>
            </div>
          </ActionForm>
        </Card>
      ) : null}
    </>
  );
}
