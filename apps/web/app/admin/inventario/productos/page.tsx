import { ActionForm } from "@/components/admin/ops/action-form";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, CardHeader, NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { requireRole, staffRoleList } from "@/lib/auth";
import { getFilaments, getStockItems } from "@/lib/inventory/data";
import { createClient } from "@/lib/supabase/server";

import { adjustStock, createStockItem, updateStockItem } from "../actions";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function StockPage() {
  await requireRole(staffRoleList);
  const supabase = await createClient();
  const [stock, filaments, { data: variants }] = await Promise.all([
    getStockItems(),
    getFilaments(),
    supabase.from("variants").select("id, name, sku, products!inner ( name, archived_at )").eq("is_active", true).order("sku"),
  ]);

  return (
    <>
      <PageHeader
        title="Producto terminado"
        description="Piezas ya impresas listas para vender. Cada cambio deja un movimiento; las reservas las hacen los pedidos."
      />

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Producto</TableHead>
            <TableHead className="text-right">En mano</TableHead>
            <TableHead className="text-right">Apartadas</TableHead>
            <TableHead className="text-right">Disponibles</TableHead>
            <TableHead>Mínimo y ubicación</TableHead>
            <TableHead>Ajustar</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {stock.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="text-muted-foreground">
                Aún no hay productos con existencias. Agrega uno abajo.
              </TableCell>
            </TableRow>
          ) : null}
          {stock.map((item) => (
            <TableRow key={item.id} className="align-top">
              <TableCell>
                <p className="font-medium">{item.productName}</p>
                <p className="text-xs text-muted-foreground">
                  {[item.sku, item.variantName, item.params?.colorName, item.label]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </TableCell>
              <TableCell className="text-right tabular-nums">{item.qty_on_hand}</TableCell>
              <TableCell className="text-right tabular-nums">{item.qty_reserved}</TableCell>
              <TableCell className="text-right tabular-nums">
                {item.low ? <Badge variant="warning">{item.available}</Badge> : item.available}
              </TableCell>
              <TableCell>
                <ActionForm
                  action={updateStockItem}
                  className="flex-row flex-wrap items-center gap-2"
                >
                  <input type="hidden" name="id" value={item.id} />
                  <Input
                    name="minQty"
                    type="number"
                    min={0}
                    defaultValue={item.min_qty}
                    className="h-8 w-16"
                    aria-label="Mínimo"
                  />
                  <Input
                    name="location"
                    defaultValue={item.location}
                    placeholder="Ubicación"
                    className="h-8 w-28"
                    aria-label="Ubicación"
                  />
                  <Button type="submit" size="xs" variant="outline">
                    Guardar
                  </Button>
                </ActionForm>
              </TableCell>
              <TableCell>
                <ActionForm action={adjustStock} className="flex-row flex-wrap items-center gap-2">
                  <input type="hidden" name="stockItemId" value={item.id} />
                  <Input
                    name="delta"
                    type="number"
                    placeholder="+3 / -1"
                    className="h-8 w-20"
                    aria-label="Piezas a sumar o restar"
                    required
                  />
                  <NativeSelect
                    name="kind"
                    defaultValue="production"
                    className="w-32"
                    aria-label="Motivo"
                  >
                    <option value="production">Producción</option>
                    <option value="adjust">Conteo físico</option>
                    <option value="return">Devolución</option>
                    <option value="purchase">Compra</option>
                  </NativeSelect>
                  <Input
                    name="note"
                    placeholder="Motivo"
                    className="h-8 w-40"
                    aria-label="Nota del ajuste"
                    required
                  />
                  <Button type="submit" size="xs">
                    Ajustar existencias
                  </Button>
                </ActionForm>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Card className="mt-6 max-w-3xl">
        <CardHeader
          title="Agregar producto al inventario"
          description="Elige la variante y, si aplica, el color de las piezas que ya están impresas."
        />
        <ActionForm action={createStockItem} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2">
            Variante
            <NativeSelect name="variantId" required>
              {(variants ?? [])
                .filter((variant) => !variant.products.archived_at)
                .map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.sku} · {variant.products.name} · {variant.name}
                  </option>
                ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Color (opcional)
            <NativeSelect name="colorName" defaultValue="">
              <option value="">Sin color específico</option>
              {filaments.map((filament) => (
                <option key={filament.id} value={filament.color_name}>
                  {filament.color_name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Mínimo
            <Input name="minQty" type="number" min={0} defaultValue={0} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Ubicación
            <Input name="location" placeholder="Repisa A" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Etiqueta (opcional)
            <Input name="label" />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit">Agregar al inventario</Button>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
