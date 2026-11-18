import { catalogRoles, getCurrentUser } from "@/lib/auth";
import { getExportProducts } from "@/lib/export/data";
import { listingsToCsv } from "@/lib/export/listing";
import { isMfaEnforced, needsMfaStepUp } from "@/lib/mfa";

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.role || !(catalogRoles as readonly string[]).includes(user.role)) {
    return new Response("No tienes acceso a la exportación.", { status: 403 });
  }
  if (needsMfaStepUp(user.role, user.aal, isMfaEnforced())) {
    return new Response("Verifica tu código de dos pasos antes de exportar.", { status: 403 });
  }

  const products = await getExportProducts();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(
    new Date(),
  );
  return new Response(listingsToCsv(products.map((product) => product.listing)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="productos-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
