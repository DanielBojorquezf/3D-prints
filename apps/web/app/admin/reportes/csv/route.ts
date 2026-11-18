import type { NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { isMfaEnforced, needsMfaStepUp } from "@/lib/mfa";
import { getSalesLines, rangeFromParams } from "@/lib/reports/data";
import { salesCsv } from "@/lib/reports/sales";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.role || !["owner", "admin", "ventas"].includes(user.role)) {
    return new Response("No tienes acceso a los reportes.", { status: 403 });
  }
  if (needsMfaStepUp(user.role, user.aal, isMfaEnforced())) {
    return new Response("Confirma tu código de verificación en dos pasos y vuelve a descargar.", { status: 403 });
  }
  const range = rangeFromParams(Object.fromEntries(request.nextUrl.searchParams));
  const lines = await getSalesLines(range.from, range.to);
  const includeCosts = user.role === "owner" || user.role === "admin";
  return new Response(salesCsv(lines, includeCosts), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ventas-${range.fromDate}-a-${range.toDate}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
