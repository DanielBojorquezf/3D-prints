import Link from "next/link";
import { notFound } from "next/navigation";

import { MarginPanel } from "@/components/admin/products/margin-panel";
import { ProductForm } from "@/components/admin/products/product-form";
import { PageHeader } from "@/components/admin/ui/form-controls";
import { catalogRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { getProductFormOptions } from "../data";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function EditProductPage({ params, searchParams }: PageProps<"/admin/productos/[id]">) {
  const user = await requireRole(catalogRoles);
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!uuid.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: product }, options, { data: block }] = await Promise.all([
    supabase
      .from("products")
      .select(
        `*, variants ( id, sku, name, price_cents, customizable, is_active, sort, model_versions ( version, models ( name, license, has_third_party_ip ) ) ),
         product_images ( storage_path, alt, sort ), product_collections ( collection_id )`,
      )
      .eq("id", id)
      .maybeSingle(),
    getProductFormOptions(),
    supabase.rpc("product_publish_block", { target: id }),
  ]);
  if (!product) notFound();

  const variants = [...product.variants].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.sort - b.sort);
  const blockedModel = variants.find((variant) => {
    const model = variant.model_versions?.models;
    return model?.has_third_party_ip || model?.license === "nc" || model?.license === "unknown";
  });
  const studioBlocked = blockedModel
    ? "Este producto está ligado a un modelo con licencia no comercial o con marca de terceros. No se genera la foto de la tienda."
    : null;

  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <>
            <Link href="/admin/productos" className="underline">
              Volver a productos
            </Link>
            {product.status === "active" && product.is_visible_in_store ? (
              <>
                {" · "}
                <Link href={`/p/${product.slug}`} className="underline">
                  Ver en la tienda
                </Link>
              </>
            ) : null}
          </>
        }
      />
      <ProductForm
        productId={product.id}
        categories={options.categories}
        collections={options.collections}
        imageBaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}
        publishBlock={block ?? null}
        studioBlocked={studioBlocked}
        saved={search.guardado === "1"}
        initialValues={{
          name: product.name,
          slug: product.slug,
          descriptionMd: product.description_md,
          categoryId: product.category_id,
          status: product.status,
          isVisibleInStore: product.is_visible_in_store,
          isFeatured: product.is_featured,
          featuredSort: product.featured_sort,
          fulfillment: product.fulfillment,
          leadTimeDays: product.lead_time_days,
          materials: product.materials,
          care: product.care,
          seoTitle: product.seo_title ?? "",
          seoDescription: product.seo_description ?? "",
          collectionIds: product.product_collections.map((link) => link.collection_id),
          variants: variants.map((variant) => ({
            id: variant.id,
            sku: variant.sku,
            name: variant.name,
            price: (variant.price_cents / 100).toFixed(2).replace(/\.00$/, ""),
            customizable: variant.customizable,
            isActive: variant.is_active,
            linkedModel: variant.model_versions
              ? `${variant.model_versions.models?.name ?? "Modelo"} v${variant.model_versions.version}`
              : null,
          })),
          images: [...product.product_images]
            .sort((a, b) => a.sort - b.sort)
            .map((image) => ({ path: image.storage_path, alt: image.alt })),
        }}
      />
      {user.role !== "ventas" ? <MarginPanel productId={product.id} /> : null}
    </>
  );
}
