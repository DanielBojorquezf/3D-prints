import { formatPesos, type PricingSettings } from "@impresiones/shared";

import { MAX_QUOTE_BYTES, quoteStl } from "@/lib/lab/quote";
import type { Calibration } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";

/** Cotización instantánea por volumen de un STL adjunto. Es un estimado: el precio final sale del rebanado. */
export async function LeadQuote({ path, pricing, calibration }: { path: string; pricing: PricingSettings; calibration: Calibration }) {
  if (!/\.stl$/i.test(path)) {
    return <p className="text-xs text-muted-foreground">Cotización instantánea solo para STL; este archivo se cotiza en el Lab.</p>;
  }
  const supabase = await createClient();
  const { data: file, error } = await supabase.storage.from("leads").download(path);
  if (error || !file) return <p className="text-xs text-destructive">No se pudo leer el adjunto para cotizar: {error?.message ?? "archivo vacío"}.</p>;
  if (file.size > MAX_QUOTE_BYTES) return <p className="text-xs text-muted-foreground">El STL pesa más de 60 MB; cotízalo en el Lab.</p>;

  let result: ReturnType<typeof quoteStl>;
  try {
    result = quoteStl(new Uint8Array(await file.arrayBuffer()), pricing, calibration);
  } catch (cause) {
    return <p className="text-xs text-destructive">{cause instanceof Error ? cause.message : "El archivo no parece un STL válido."}</p>;
  }
  const { quote, bboxMm, fits, volumeCm3 } = result;
  return (
    <div className="rounded-md border bg-muted/40 p-3 text-sm">
      <p className="font-medium">
        Estimado: {formatPesos(quote.low.priceCents)} – {formatPesos(quote.high.priceCents)}
        <span className="ml-1 text-xs font-normal text-muted-foreground">(± {quote.rangePct}%, sin rebanar)</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
        {bboxMm.x.toFixed(0)} × {bboxMm.y.toFixed(0)} × {bboxMm.z.toFixed(0)} mm · {volumeCm3.toFixed(1)} cm³ · ≈ {quote.grams.toFixed(0)} g ·{" "}
        {Math.round(quote.printSeconds / 60)} min · costo ≈ {formatPesos(quote.cost.costCents)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {calibration.samples >= 3
          ? `Calibrado con ${calibration.samples} rebanados (error medio ${calibration.meanErrorPct ?? "—"}%).`
          : "Con los factores de configuración; se calibra solo cuando haya 3 rebanados o más."}
      </p>
      {!fits ? <p className="mt-1 text-xs font-medium text-destructive">No cabe en la cama de 256 mm: habría que partirlo o escalarlo.</p> : null}
    </div>
  );
}
