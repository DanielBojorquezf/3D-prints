import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

import { catalogRoles, requireRole } from "@/lib/auth";

/** «Vista previa»: activa el modo borrador solo para el equipo de catálogo y abre la home. */
export async function GET() {
  await requireRole(catalogRoles);
  (await draftMode()).enable();
  redirect("/");
}
