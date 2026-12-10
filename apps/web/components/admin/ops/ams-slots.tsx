import { Meter } from "@/components/admin/ui/form-controls";
import type { SpoolRow } from "@/lib/inventory/data";
import { cn } from "@/lib/utils";

const grams = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

/** Las 4 ranuras del AMS 2 Pro con el carrete cargado en cada una. */
export function AmsSlots({ spools, lowGrams = 150, highlight = [] }: { spools: SpoolRow[]; lowGrams?: number; highlight?: string[] }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ranuras del AMS">
      {[1, 2, 3, 4].map((slot) => {
        const spool = spools.find((item) => item.ams_slot === slot);
        const pct = spool && spool.initial_g > 0 ? (spool.remaining_g / spool.initial_g) * 100 : 0;
        const low = spool ? spool.remaining_g < lowGrams : false;
        const wanted = spool?.filament ? highlight.includes(spool.filament.color_name.toLowerCase()) : false;
        return (
          <li
            key={slot}
            className={cn(
              "flex flex-col rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgb(27_26_25/0.04)]",
              wanted && "border-primary ring-1 ring-primary",
              !spool?.filament && "border-dashed bg-transparent shadow-none",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Ranura {slot}</p>
              {low ? <p className="text-xs font-medium text-destructive">Por acabarse</p> : null}
            </div>
            {spool?.filament ? (
              <>
                <div className="mt-3 flex items-center gap-3">
                  <span
                    className="size-10 shrink-0 rounded-full border border-black/15 shadow-[inset_0_-6px_10px_rgb(0_0_0/0.12)]"
                    style={{ backgroundColor: spool.filament.color_hex }}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{spool.filament.color_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {spool.filament.material} · {spool.filament.brand}
                    </p>
                  </div>
                </div>
                <Meter className="mt-4" value={pct} tone={low ? "destructive" : "default"} />
                <p className="mt-2 text-sm tabular-nums">
                  <span className="font-medium">{grams.format(spool.remaining_g)} g</span>{" "}
                  <span className="text-muted-foreground">
                    de {grams.format(spool.initial_g)} g
                  </span>
                </p>
              </>
            ) : (
              <p className="mt-3 flex flex-1 items-center text-sm text-muted-foreground">
                Vacía. Carga un carrete abajo.
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
