import { formatPesos, statusLabels } from "@impresiones/shared";
import Link from "next/link";

import { FeaturedOrder } from "@/components/admin/products/featured-order";
import { FlagToggle } from "@/components/admin/products/flag-toggle";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { catalogRoles, requireRole } from "@/lib/auth";
import { imageUrl } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function AdminProductsPage({ searchParams }: PageProps<"/admin/productos">) {
  await requireRole(catalogRoles);
  const params = await searchParams;
  const q = one(params.q)?.trim() ?? "";
  const status = one(params.estado) ?? "";
  const category = one(params.categoria) ?? "";
  const supabase = await createClient();

  if (one(params.destacados)) {
    const { data: featured, error: featuredError } = await supabase
      .from("products")
      .select("id, name, product_images ( storage_path, sort )")
      .eq("is_featured", true)
      .is("archived_at", null)
      .order("featured_sort")
      .order("name");
    if (featuredError) throw new Error(`No se pudieron leer los destacados: ${featuredError.message}`);
    return (
      <>
        <PageHeader
          title="Orden de destacados"
          description="Así aparecen en «Lo más pedido» de la página de inicio y al ordenar el catálogo por destacados. El primero ocupa el lugar grande."
          actions={
            <Button asChild variant="outline">
              <Link href="/admin/productos">Volver a productos</Link>
            </Button>
          }
        />
        <FeaturedOrder
          items={(featured ?? []).map((product) => {
            const image = [...product.product_images].sort((a, b) => a.sort - b.sort)[0];
            return { id: product.id, name: product.name, image: image ? imageUrl(image.storage_path) : null };
          })}
        />
      </>
    );
  }

  let query = supabase
    .from("products")
    .select(
      "id, name, slug, status, is_visible_in_store, is_featured, updated_at, categories ( name ), variants ( price_cents, is_active ), product_images ( storage_path, alt, sort )",
    )
    .order("updated_at", { ascending: false });
  if (q) query = query.ilike("name", `%${q}%`);
  if (status === "draft" || status === "active" || status === "archived") query = query.eq("status", status);
  if (category) query = query.eq("category_id", category);

  const [{ data: products, error }, { data: categories }] = await Promise.all([
    query,
    supabase.from("categories").select("id, name").order("sort"),
  ]);
  if (error) throw new Error(`No se pudieron leer los productos: ${error.message}`);

  const blocks = await Promise.all(
    (products ?? []).map(async (product) => {
      const { data } = await supabase.rpc("product_publish_block", { target: product.id });
      return [product.id, data] as const;
    }),
  );
  const blockById = new Map(blocks);

  return (
    <>
      <PageHeader
        title="Productos"
        description="Lo que se vende en la tienda. Un producto ligado a un modelo con licencia no comercial o con marcas de terceros no se puede publicar."
        actions={
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href="/admin/productos?destacados=1">Ordenar destacados</Link>
            </Button>
            <Button asChild>
              <Link href="/admin/productos/nuevo">Crear producto</Link>
            </Button>
          </div>
        }
      />

      <form className="mb-4 flex flex-wrap items-end gap-2" action="/admin/productos">
        <Input name="q" defaultValue={q} placeholder="Buscar por nombre" className="w-56 bg-card" aria-label="Buscar por nombre" />
        <NativeSelect name="estado" defaultValue={status} className="w-40" aria-label="Estado">
          <option value="">Todos los estados</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="categoria" defaultValue={category} className="w-44" aria-label="Categoría">
          <option value="">Todas las categorías</option>
          {(categories ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-14">Foto</TableHead>
            <TableHead>Producto</TableHead>
            <TableHead>Categoría</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Desde</TableHead>
            <TableHead>Visible</TableHead>
            <TableHead>Destacado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(products ?? []).length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                No hay productos con estos filtros.
              </TableCell>
            </TableRow>
          ) : null}
          {(products ?? []).map((product) => {
            const image = [...product.product_images].sort((a, b) => a.sort - b.sort)[0];
            const prices = product.variants.filter((v) => v.is_active).map((v) => v.price_cents);
            const block = blockById.get(product.id);
            return (
              <TableRow key={product.id}>
                <TableCell>
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- miniaturas de 40 px de orígenes variados
                    <img src={imageUrl(image.storage_path)} alt="" className="size-10 rounded-md border object-cover" />
                  ) : (
                    <div className="size-10 rounded-md border bg-muted" />
                  )}
                </TableCell>
                <TableCell>
                  <Link href={`/admin/productos/${product.id}`} className="font-medium hover:underline">
                    {product.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">/{product.slug}</p>
                  {block ? <p className="mt-1 max-w-80 text-xs text-destructive">{block}</p> : null}
                </TableCell>
                <TableCell>{product.categories?.name ?? "Sin categoría"}</TableCell>
                <TableCell>
                  <Badge
                    variant={product.status === "active" ? "success" : product.status === "draft" ? "warning" : "outline"}
                  >
                    {statusLabels[product.status]}
                  </Badge>
                </TableCell>
                <TableCell className="tabular-nums">{prices.length ? formatPesos(Math.min(...prices)) : "Sin precio"}</TableCell>
                <TableCell>
                  <FlagToggle
                    productId={product.id}
                    field="is_visible_in_store"
                    value={product.is_visible_in_store}
                    label={`Mostrar ${product.name} en la tienda`}
                  />
                </TableCell>
                <TableCell>
                  <FlagToggle
                    productId={product.id}
                    field="is_featured"
                    value={product.is_featured}
                    label={`Destacar ${product.name}`}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
}
