import Link from "next/link";

import { Card, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { managerRoles, requireRole } from "@/lib/auth";

const sections = [
  { href: "/admin/configuracion/costos", title: "Costos", description: "Tarifas de máquina y trabajo, merma, margen, comisiones por canal y cotización por volumen." },
  { href: "/admin/configuracion/ia", title: "IA", description: "Proveedor y modelo del asistente del Lab, precios por token y límite de gasto mensual." },
];

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function SettingsPage() {
  await requireRole(managerRoles);
  return (
    <>
      <PageHeader title="Configuración" description="Valores que usan el Lab, la tienda y el asistente." />
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((section) => (
          <Link key={section.href} href={section.href} className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2">
            <Card className="h-full hover:border-primary">
              <CardTitle>{section.title}</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">{section.description}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
