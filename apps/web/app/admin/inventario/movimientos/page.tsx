import { movementKindLabels, type MovementKind } from "@impresiones/shared";

import { PageHeader } from "@/components/admin/ui/form-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { requireRole, staffRoleList } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const when = new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short", timeZone: "America/Mexico_City" });
const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function MovementsPage() {
  await requireRole(staffRoleList);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_movements")
    .select(
      "id, created_at, kind, qty, reserved_qty, grams, note, order_id, stock_items ( label, params, variants ( sku, products ( name ) ) ), spools ( filaments ( material, color_name ) )",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`No se pudieron leer los movimientos: ${error.message}`);
  const orderIds = [...new Set((data ?? []).map((movement) => movement.order_id).filter((id): id is string => Boolean(id)))];
  const { data: orders } = orderIds.length
    ? await supabase.from("orders").select("id, number").in("id", orderIds)
    : { data: [] as { id: string; number: string }[] };
  const orderNumber = new Map((orders ?? []).map((order) => [order.id, order.number]));

  return (
    <>
      <PageHeader
        title="Movimientos"
        description="Libro mayor del inventario: los últimos 200 cambios, del más reciente al más antiguo."
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fecha</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Artículo</TableHead>
            <TableHead className="text-right">Piezas</TableHead>
            <TableHead className="text-right">Apartadas</TableHead>
            <TableHead className="text-right">Gramos</TableHead>
            <TableHead>Nota</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(data ?? []).map((movement) => {
            const stock = movement.stock_items;
            const spool = movement.spools?.filaments;
            const params = (stock?.params ?? {}) as { colorName?: string };
            return (
              <TableRow key={movement.id}>
                <TableCell className="whitespace-nowrap">
                  {when.format(new Date(movement.created_at))}
                </TableCell>
                <TableCell>{movementKindLabels[movement.kind as MovementKind]}</TableCell>
                <TableCell>
                  {stock
                    ? [stock.variants?.sku, stock.variants?.products?.name, params.colorName]
                        .filter(Boolean)
                        .join(" · ")
                    : spool
                      ? `Carrete ${spool.material} ${spool.color_name}`
                      : ""}
                  {movement.order_id && orderNumber.get(movement.order_id) ? (
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      · {orderNumber.get(movement.order_id)}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {movement.qty ? signed(movement.qty) : ""}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {movement.reserved_qty ? signed(movement.reserved_qty) : ""}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {Number(movement.grams) ? signed(Number(movement.grams)) : ""}
                </TableCell>
                <TableCell className="max-w-[28ch] truncate text-muted-foreground">
                  {movement.note}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
}
