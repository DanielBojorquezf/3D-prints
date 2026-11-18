import { PricingForm } from "@/components/admin/settings/pricing-form";
import { PageHeader } from "@/components/admin/ui/form-controls";
import { managerRoles, requireRole } from "@/lib/auth";
import { getPricingSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function CostSettingsPage() {
  await requireRole(managerRoles);
  const supabase = await createClient();
  const [pricing, { data: filaments }] = await Promise.all([
    getPricingSettings(supabase),
    supabase.from("filaments").select("cost_per_kg_cents").eq("material", "PLA").is("archived_at", null),
  ]);
  const costs = (filaments ?? []).map((row) => row.cost_per_kg_cents).filter((value) => value > 0);
  const average = costs.length ? Math.round(costs.reduce((sum, value) => sum + value, 0) / costs.length) : 0;

  return (
    <>
      <PageHeader
        title="Costos"
        description="Con estos valores se calcula el costo completo de cada pieza (filamento, purga, merma, máquina, trabajo y licencia) y el precio sugerido por canal. El costo del filamento sale de cada carrete en Inventario."
      />
      <PricingForm initial={pricing} filamentCostPerKgCents={average} />
    </>
  );
}
