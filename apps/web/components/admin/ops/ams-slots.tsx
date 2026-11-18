import type { SpoolRow } from "@/lib/inventory/data";
import { cn } from "@/lib/utils";

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

/** Las 4 ranuras del AMS 2 Pro con el carrete cargado en cada una. */
export function AmsSlots({ spools, lowGrams = 150, highlight = [] }: { spools: SpoolRow[]; lowGrams?: number; highlight?: string[] }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ranuras del AMS">
      {[1, 2, 3, 4].map((slot) => {
        const spool = spools.find((item) => item.ams_slot === slot);
        const pct = spool && spool.initial_g > 0 ? Math.max(0, Math.min(100, (spool.remaining_g / spool.initial_g) * 100)) : 0;
        const low = spool ? spool.remaining_g < lowGrams : false;
        const wanted = spool?.filament ? highlight.includes(spool.filament.color_name.toLowerCase()) : false;
        return (
          <li key={slot} className={cn("rounded-xl border bg-card p-4", wanted && "border-primary")}>
            <p className="text-xs text-muted-foreground">Ranura {slot}</p>
            {spool?.filament ? (
              <>
                <div className="mt-2 flex items-center gap-3">
                  <span className="size-9 shrink-0 rounded-full border" style={{ backgroundColor: spool.filament.color_hex }} aria-hidden />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{spool.filament.color_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {spool.filament.material} · {spool.filament.brand}
                    </p>
                  </div>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className={cn("h-full", low ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
                </div>
                <p className={cn("mt-1 text-sm tabular-nums", low && "font-medium text-destructive")}>
                  {grams.format(spool.remaining_g)} g de {grams.format(spool.initial_g)} g{low ? " · por acabarse" : ""}
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Vacía</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
