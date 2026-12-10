import { CostCalculator } from "@/components/admin/calculator/cost-calculator";
import { requireRole, staffRoleList } from "@/lib/auth";
import { getFilaments } from "@/lib/inventory/data";
import { getPricingSettings } from "@/lib/settings";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function CalculatorPage() {
  const user = await requireRole(staffRoleList);
  const [pricing, filaments] = await Promise.all([getPricingSettings(), getFilaments()]);

  return (
    <CostCalculator
      pricing={pricing}
      canEditSettings={user.role === "owner" || user.role === "admin"}
      filaments={filaments.map((filament) => ({
        id: filament.id,
        label: `${filament.material} ${filament.color_name} · ${filament.brand}`,
        hex: filament.color_hex,
        costPerKgCents: filament.cost_per_kg_cents,
      }))}
    />
  );
}
