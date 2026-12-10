import { formatPesos } from "@impresiones/shared";
import Link from "next/link";

import { Badge } from "@/components/admin/ui/badge";
import { Card, CardHeader } from "@/components/admin/ui/form-controls";
import { adminFeatures } from "@/lib/admin/features";
import { loadFilaments } from "@/lib/lab/data";
import { costFromSlice } from "@/lib/lab/cost";
import { parseGramsBySlot } from "@/lib/lab/slice";
import { marginReport, type MarginStatus } from "@/lib/pricing";
import { getPricingSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

const statusText: Record<MarginStatus, { label: string; variant: "destructive" | "warning" | "success" }> = {
  loss: { label: "Pierdes dinero", variant: "destructive" },
  below_minimum: { label: "Bajo el mínimo", variant: "destructive" },
  below_suggested: { label: "Bajo el sugerido", variant: "warning" },
  ok: { label: "Margen sano", variant: "success" },
};

/** Margen por variante contra el rebanado de referencia. Solo para owner, admin y lab: ventas no ve costos. */
export async function MarginPanel({ productId }: { productId: string }) {
  const supabase = await createClient();
  const [{ data: variants }, pricing, filaments] = await Promise.all([
    supabase
      .from("variants")
      .select("id, sku, name, price_cents, is_active, slice_result_id, model_version_id, model_versions ( model_id, models ( license_cost_cents ) )")
      .eq("product_id", productId)
      .order("sort"),
    getPricingSettings(supabase),
    loadFilaments(supabase),
  ]);
  if (!variants?.length) return null;

  const sliceIds = variants.flatMap((variant) => (variant.slice_result_id ? [variant.slice_result_id] : []));
  const versionIds = variants.flatMap((variant) => (!variant.slice_result_id && variant.model_version_id ? [variant.model_version_id] : []));
  const [{ data: byId }, { data: byVersion }] = await Promise.all([
    sliceIds.length
      ? supabase.from("slice_results").select("id, model_version_id, grams_by_slot, print_seconds, created_at").in("id", sliceIds)
      : Promise.resolve({ data: [] }),
    versionIds.length
      ? supabase
          .from("slice_results")
          .select("id, model_version_id, grams_by_slot, print_seconds, created_at")
          .in("model_version_id", versionIds)
          .is("draft_id", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const rows = variants.map((variant) => {
    const slice =
      (byId ?? []).find((item) => item.id === variant.slice_result_id) ?? (byVersion ?? []).find((item) => item.model_version_id === variant.model_version_id);
    if (!slice) return { variant, report: null, reference: false };
    const cost = costFromSlice({ slots: parseGramsBySlot(slice.grams_by_slot), printSeconds: slice.print_seconds }, filaments, pricing, {
      licenseCentsPerUnit: variant.model_versions?.models?.license_cost_cents ?? 0,
    });
    return { variant, report: marginReport(variant.price_cents, cost.costCents, pricing, "web"), reference: Boolean(variant.slice_result_id) };
  });

  return (
    <Card className="mt-4">
      <CardHeader
        title="Margen por variante"
        description={`Precio publicado contra el costo del rebanado de referencia (canal web, margen objetivo ${pricing.margin_pct}%). Solo lo ven owner, admin y lab.`}
      />
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 pr-2 font-medium">Variante</th>
              <th className="py-1 pr-2 text-right font-medium">Precio</th>
              <th className="py-1 pr-2 text-right font-medium">Costo</th>
              <th className="py-1 pr-2 text-right font-medium">Ganancia</th>
              <th className="py-1 pr-2 text-right font-medium">Sugerido</th>
              <th className="py-1 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ variant, report, reference }) => (
              <tr key={variant.id} className="border-t">
                <td className="py-1.5 pr-2">
                  {variant.name} <span className="text-xs text-muted-foreground">{variant.sku}</span>
                </td>
                <td className="py-1.5 pr-2 text-right">{formatPesos(variant.price_cents)}</td>
                {report ? (
                  <>
                    <td className="py-1.5 pr-2 text-right">{formatPesos(report.costCents)}</td>
                    <td className={`py-1.5 pr-2 text-right ${report.profitCents < 0 ? "text-destructive" : ""}`}>
                      {formatPesos(report.profitCents)}
                      {report.marginPct !== null ? <span className="text-xs text-muted-foreground"> ({report.marginPct}%)</span> : null}
                    </td>
                    <td className="py-1.5 pr-2 text-right">{formatPesos(report.suggestedCents)}</td>
                    <td className="py-1.5">
                      <Badge variant={statusText[report.status].variant}>{statusText[report.status].label}</Badge>
                      {!reference ? <span className="ml-1 text-xs text-muted-foreground">último rebanado</span> : null}
                    </td>
                  </>
                ) : (
                  <td colSpan={4} className="py-1.5 text-xs text-muted-foreground">
                    {!adminFeatures.lab ? (
                      <>
                        Sin costo de referencia.{" "}
                        <Link href="/admin/calculadora" className="underline">
                          Calcula el costo de la pieza
                        </Link>
                      </>
                    ) : variant.model_version_id && variant.model_versions?.model_id ? (
                      <>
                        Sin rebanado.{" "}
                        <Link href={`/admin/lab/${variant.model_versions.model_id}?v=${variant.model_version_id}`} className="underline">
                          Rebánalo en el Lab
                        </Link>
                      </>
                    ) : (
                      "Sin modelo ligado: liga una versión desde el Lab para calcular el costo."
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
