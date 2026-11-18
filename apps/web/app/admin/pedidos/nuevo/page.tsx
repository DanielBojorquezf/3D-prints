import Link from "next/link";

import { ManualOrderForm } from "@/components/admin/ops/manual-order-form";
import { PageHeader } from "@/components/admin/ui/form-controls";
import { catalogRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { createManualOrderAction } from "../actions";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function NewManualOrderPage() {
  await requireRole(catalogRoles);
  const supabase = await createClient();
  const [{ data: variants }, { data: filaments }] = await Promise.all([
    supabase
      .from("variants")
      .select("id, name, sku, price_cents, customizable, products!inner ( name, archived_at )")
      .eq("is_active", true)
      .is("products.archived_at", null)
      .order("sku"),
    supabase.from("filaments").select("color_name").is("archived_at", null).order("sort"),
  ]);

  return (
    <>
      <Link href="/admin/pedidos" className="text-sm text-muted-foreground">
        Pedidos
      </Link>
      <PageHeader
        title="Registrar pedido manual"
        description="Para ventas por WhatsApp, Marketplace, Mercado Libre o en persona. Aparta existencias igual que la tienda y entra a la cola al marcarse pagado."
      />
      <div className="max-w-5xl">
        <ManualOrderForm
          action={createManualOrderAction}
          variants={(variants ?? []).map((variant) => ({
            id: variant.id,
            label: `${variant.sku} · ${variant.products.name} · ${variant.name}`,
            priceCents: variant.price_cents,
            customizable: variant.customizable,
          }))}
          colors={[...new Set((filaments ?? []).map((filament) => filament.color_name))]}
        />
      </div>
    </>
  );
}
