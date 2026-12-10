import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductGrid } from "@/components/store/product-card";
import { getCustomerColors } from "@/lib/store/availability";
import { getCategories, getStoreContent, getStoreProducts, type StoreProduct } from "@/lib/store/data";

export type CatalogSearch = { orden?: string; entrega?: string; q?: string };

const sortOptions = [
  { value: "destacados", label: "Destacados" },
  { value: "precio-asc", label: "Precio: menor a mayor" },
  { value: "precio-desc", label: "Precio: mayor a menor" },
  { value: "nuevos", label: "Más nuevos" },
] as const;

const deliveryOptions = [
  { value: "", label: "Cualquier entrega" },
  { value: "existencias", label: "Listo para enviar" },
  { value: "pedido", label: "Bajo pedido" },
] as const;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function readCatalogSearch(params: Record<string, string | string[] | undefined>): CatalogSearch {
  return { orden: first(params.orden), entrega: first(params.entrega), q: first(params.q) };
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function applyFilters(products: StoreProduct[], search: CatalogSearch) {
  let result = products;
  if (search.entrega === "existencias") result = result.filter((p) => p.fulfillment !== "made_to_order");
  if (search.entrega === "pedido") result = result.filter((p) => p.fulfillment !== "stock");
  const query = search.q?.trim();
  if (query) {
    const needle = normalize(query);
    result = result.filter((p) => normalize(`${p.name} ${p.description}`).includes(needle));
  }
  const sorted = [...result];
  if (search.orden === "precio-asc") sorted.sort((a, b) => a.priceCents - b.priceCents);
  else if (search.orden === "precio-desc") sorted.sort((a, b) => b.priceCents - a.priceCents);
  else if (search.orden === "nuevos") sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  else sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.featuredSort - b.featuredSort);
  return sorted;
}

export async function CatalogView({ categorySlug, search }: { categorySlug?: string; search: CatalogSearch }) {
  const [products, categories] = await Promise.all([getStoreProducts(), getCategories()]);
  const category = categorySlug ? categories.find((item) => item.slug === categorySlug) : undefined;
  if (categorySlug && !category) notFound();

  const inCategory = category ? products.filter((p) => p.categorySlug === category.slug) : products;
  const visible = applyFilters(inCategory, search);
  const action = category ? `/catalogo/${category.slug}` : "/catalogo";
  const content = await getStoreContent();
  const swatches = await getCustomerColors(content.blocks.hero.colors);
  const filtered = Boolean(search.q?.trim() || search.entrega);
  const customizable = inCategory.filter((p) => p.customizable).length;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <div className="grid gap-6 border-b border-linea pb-8 md:grid-cols-[1.4fr_1fr] md:items-end">
        <div>
          <h1 className="display text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95]">
            {category ? category.name : "Catálogo"}
          </h1>
          <p className="mt-4 max-w-xl text-lg text-pizarra">
            {category
              ? `${category.name} impresos en nuestro taller. Elige uno listo para enviar o personalízalo con tu nombre y color.`
              : "Piezas impresas en nuestro taller, en PLA y PETG. Las personalizables se ajustan a tu nombre y color."}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-panel bg-linea text-sm">
          <div className="bg-blanco p-4">
            <dt className="text-pizarra">Productos</dt>
            <dd className="display mt-1 text-2xl">{inCategory.length}</dd>
          </div>
          <div className="bg-blanco p-4">
            <dt className="text-pizarra">Personalizables</dt>
            <dd className="display mt-1 text-2xl">{customizable}</dd>
          </div>
        </dl>
      </div>

      <nav aria-label="Categorías" className="mt-6 flex gap-2 overflow-x-auto pb-1">
        <Link
          href="/catalogo"
          aria-current={!category ? "page" : undefined}
          className={`shrink-0 rounded-pill px-4 py-2 text-sm ${!category ? "bg-marino text-blanco" : "bg-blanco"}`}
        >
          Todo
        </Link>
        {categories.map((item) => (
          <Link
            key={item.id}
            href={`/catalogo/${item.slug}`}
            aria-current={item.slug === category?.slug ? "page" : undefined}
            className={`shrink-0 rounded-pill px-4 py-2 text-sm ${
              item.slug === category?.slug ? "bg-marino text-blanco" : "bg-blanco"
            }`}
          >
            {item.name}
          </Link>
        ))}
      </nav>

      <form
        action={action}
        className="mt-4 grid gap-3 rounded-panel bg-blanco p-4 text-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto] lg:items-end"
      >
        <label className="flex flex-col gap-1">
          Buscar
          <input
            name="q"
            defaultValue={search.q}
            placeholder="Llavero, maceta"
            className="h-10 rounded-md border border-linea bg-blanco px-3"
          />
        </label>
        <label className="flex flex-col gap-1">
          Ordenar
          <select name="orden" defaultValue={search.orden ?? "destacados"} className="h-10 rounded-md border border-linea bg-blanco px-3">
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Entrega
          <select name="entrega" defaultValue={search.entrega ?? ""} className="h-10 rounded-md border border-linea bg-blanco px-3">
            {deliveryOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-10 rounded-pill bg-marino px-5 text-blanco hover:bg-marino-3"
        >
          Aplicar filtros
        </button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-pizarra">
        <p aria-live="polite">
          {visible.length === 1 ? "1 producto" : `${visible.length} productos`}
        </p>
        {filtered ? (
          <Link href={action} className="underline underline-offset-4 hover:text-marino">
            Quitar filtros
          </Link>
        ) : null}
      </div>

      <ProductGrid
        products={visible}
        swatches={swatches}
        asymmetric={!filtered}
        emptyTitle={filtered ? "Ningún producto coincide con tu búsqueda." : undefined}
        emptyBody={
          filtered ? "Prueba con otra palabra o quita los filtros de entrega." : undefined
        }
      />
    </div>
  );
}

export function CatalogFallback() {
  return <div className="mx-auto min-h-[60vh] max-w-6xl px-5 py-14" />;
}
