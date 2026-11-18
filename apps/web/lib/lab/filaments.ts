import type { FilamentOption } from "@impresiones/shared";

export type LabFilament = FilamentOption & {
  slug: string;
  costPerKgCents: number;
  densityGCm3: number;
  availableForCustomers: boolean;
};

type FilamentRow = {
  id: string;
  material: string;
  name: string;
  color_name: string;
  color_hex: string;
  cost_per_kg_cents: number;
  density_g_cm3: number;
  is_available_for_customers: boolean;
};

type SpoolRow = { filament_id: string; remaining_g: number; status: string };

export function filamentSlug(material: string, colorName: string) {
  return `${material}-${colorName}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Une el catálogo de filamentos con los gramos que quedan en carretes no vacíos. */
export function buildFilaments(rows: FilamentRow[], spools: SpoolRow[]): LabFilament[] {
  const stock = new Map<string, number>();
  for (const spool of spools) {
    if (spool.status === "empty") continue;
    stock.set(spool.filament_id, (stock.get(spool.filament_id) ?? 0) + Number(spool.remaining_g));
  }
  return rows.map((row) => ({
    id: row.id,
    slug: filamentSlug(row.material, row.color_name),
    name: `${row.material} ${row.color_name}`,
    hex: row.color_hex,
    material: row.material,
    stock_g: Math.round(stock.get(row.id) ?? 0),
    costPerKgCents: row.cost_per_kg_cents,
    densityGCm3: Number(row.density_g_cm3),
    availableForCustomers: row.is_available_for_customers,
  }));
}

/** El manifiesto puede nombrar un filamento por id o por «material-color» (pla-azul). */
export function resolveFilament(ref: string | undefined, filaments: LabFilament[]): LabFilament | undefined {
  if (!ref) return undefined;
  const key = ref.toLowerCase();
  return filaments.find((filament) => filament.id === ref || filament.slug === key);
}
