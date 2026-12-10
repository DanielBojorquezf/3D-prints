import { ChevronRight, Coins, Sparkles } from "lucide-react";
import Link from "next/link";

import { Card, CardDescription, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { adminFeatures } from "@/lib/admin/features";
import { managerRoles, requireRole } from "@/lib/auth";

const sections = [
  {
    href: "/admin/configuracion/costos",
    title: "Costos",
    description:
      "Luz, desgaste de máquina, trabajo, merma, margen, comisiones por canal y cotización por volumen.",
    icon: Coins,
    visible: true,
  },
  {
    href: "/admin/configuracion/ia",
    title: "IA",
    description:
      "Proveedor y modelo del asistente del Lab, precios por token y límite de gasto mensual.",
    icon: Sparkles,
    visible: adminFeatures.lab,
  },
].filter((section) => section.visible);

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function SettingsPage() {
  await requireRole(managerRoles);
  return (
    <>
      <PageHeader
        title="Configuración"
        description="Valores que usan la calculadora, los precios sugeridos y la tienda."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Card className="flex h-full items-start gap-3 transition-colors hover:border-input">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <section.icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <CardTitle>{section.title}</CardTitle>
                <CardDescription>{section.description}</CardDescription>
              </span>
              <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
