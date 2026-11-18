import Link from "next/link";

import { CollectionForm } from "@/components/admin/collections/collection-form";
import { imageUrl } from "@/lib/store/data";
import { Badge } from "@/components/admin/ui/badge";
import { Card, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { catalogRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const zone = "America/Mexico_City";
const day = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: zone });
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: zone });

function phaseOf(collection: { is_visible: boolean; starts_at: string | null; ends_at: string | null }) {
  const now = Date.now();
  if (!collection.is_visible) return { label: "Oculta", variant: "outline" } as const;
  if (collection.ends_at && new Date(collection.ends_at).getTime() <= now) return { label: "Terminó", variant: "outline" } as const;
  if (!collection.starts_at || new Date(collection.starts_at).getTime() <= now) {
    return { label: "Vigente", variant: "success" } as const;
  }
  return { label: "Programada", variant: "warning" } as const;
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function CollectionsPage({ searchParams }: PageProps<"/admin/colecciones">) {
  await requireRole(catalogRoles);
  const { editar } = await searchParams;
  const supabase = await createClient();
  const { data: collections, error } = await supabase
    .from("collections")
    .select("*, product_collections ( product_id )")
    .order("priority", { ascending: false });
  if (error) throw new Error(`No se pudieron leer las temporadas: ${error.message}`);

  const editing = (collections ?? []).find((collection) => collection.id === editar);

  return (
    <>
      <PageHeader
        title="Temporadas"
        description="Colecciones con fechas: Navidad, Día de Muertos, regreso a clases. La landing muestra la vigente de mayor prioridad."
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Temporada</TableHead>
              <TableHead>Fechas</TableHead>
              <TableHead>Productos</TableHead>
              <TableHead>Prioridad</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(collections ?? []).map((collection) => {
              const phase = phaseOf(collection);
              return (
                <TableRow key={collection.id}>
                  <TableCell>
                    <Link href={`/admin/colecciones?editar=${collection.id}`} className="font-medium hover:underline">
                      {collection.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">/temporada/{collection.slug}</p>
                  </TableCell>
                  <TableCell className="text-sm">
                    {collection.starts_at ? day.format(new Date(collection.starts_at)) : "Sin inicio"} a{" "}
                    {collection.ends_at ? day.format(new Date(collection.ends_at)) : "sin fin"}
                  </TableCell>
                  <TableCell>{collection.product_collections.length}</TableCell>
                  <TableCell>{collection.priority}</TableCell>
                  <TableCell>
                    <Badge variant={phase.variant}>{phase.label}</Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <CardTitle>{editing ? `Editar ${editing.name}` : "Crear temporada"}</CardTitle>
            {editing ? (
              <Link href="/admin/colecciones" className="text-sm underline">
                Crear otra
              </Link>
            ) : null}
          </div>
          <CollectionForm
            key={editing?.id ?? "nueva"}
            values={{
              id: editing?.id ?? "",
              name: editing?.name ?? "",
              slug: editing?.slug ?? "",
              description: editing?.description ?? "",
              startsAt: editing?.starts_at ? isoDay.format(new Date(editing.starts_at)) : "",
              endsAt: editing?.ends_at ? isoDay.format(new Date(editing.ends_at)) : "",
              priority: editing?.priority ?? 0,
              isVisible: editing?.is_visible ?? true,
              heroImage: editing?.hero_image ? imageUrl(editing.hero_image) : "",
            }}
          />
          <p className="mt-3 text-xs text-muted-foreground">Asigna productos a la temporada desde la ficha de cada producto.</p>
        </Card>
      </div>
    </>
  );
}
