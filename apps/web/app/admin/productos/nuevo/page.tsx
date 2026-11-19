import Link from "next/link";

import { ProductForm } from "@/components/admin/products/product-form";
import { PageHeader } from "@/components/admin/ui/form-controls";
import { catalogRoles, requireRole } from "@/lib/auth";

import { getProductFormOptions } from "../data";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function NewProductPage() {
  await requireRole(catalogRoles);
  const { categories, collections } = await getProductFormOptions();

  return (
    <>
      <PageHeader
        title="Crear producto"
        description={
          <>
            Se guarda como borrador hasta que lo publiques. <Link href="/admin/productos" className="underline">Volver a productos</Link>
          </>
        }
      />
      <ProductForm
        categories={categories}
        collections={collections}
        imageBaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}
        publishBlock={null}
        studioBlocked={null}
        saved={false}
        initialValues={{
          name: "",
          slug: "",
          descriptionMd: "",
          categoryId: null,
          status: "draft",
          isVisibleInStore: false,
          isFeatured: false,
          featuredSort: 0,
          fulfillment: "made_to_order",
          leadTimeDays: 2,
          materials: "PLA.",
          care: "Lejos del sol directo y del calor.",
          seoTitle: "",
          seoDescription: "",
          collectionIds: [],
          variants: [{ sku: "", name: "Único", price: "", customizable: false, isActive: true }],
          images: [],
        }}
      />
    </>
  );
}
