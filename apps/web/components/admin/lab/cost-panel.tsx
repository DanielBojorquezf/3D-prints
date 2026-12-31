"use client";

import { channelLabels, formatPesos, type PricingSettings } from "@impresiones/shared";
import { useMemo, useState, useTransition } from "react";

import { requestSliceAction } from "@/app/admin/lab/[id]/actions";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import type { LabFilament } from "@/lib/lab/filaments";
import type { SlotGrams } from "@/lib/lab/slice";
import { computeCost, forQuantity, priceAllChannels } from "@/lib/pricing";

export type CostPanelSlice = {
  id: string;
  slots: SlotGrams[];
  totalGrams: number;
  purgeGrams: number;
  printSeconds: number;
  colorChanges: number;
  plates: number;
  source: string;
  createdAt: string;
};

type Props = {
  modelId: string;
  versionId: string;
  slice: CostPanelSlice | null;
  filaments: LabFilament[];
  /** parte → filament id, para nombrar las ranuras si el worker no trae filament_id. */
  filamentMap: Record<string, string>;
  pricing: PricingSettings;
  licenseCentsPerUnit: number;
  profileName: string | null;
};

const grams = (value: number) => `${value.toLocaleString("es-MX", { maximumFractionDigits: 1 })} g`;
const duration = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
};

export function CostPanel({
  modelId,
  versionId,
  slice,
  filaments,
  filamentMap,
  pricing,
  licenseCentsPerUnit,
  profileName,
}: Props) {
  const [qty, setQty] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const mappedIds = Object.values(filamentMap);

  const rows = useMemo(() => {
    if (!slice) return [];
    return slice.slots.map((slot, index) => {
      const filament =
        filaments.find((item) => item.id === slot.filamentId) ??
        filaments.find((item) => item.id === mappedIds[index]) ??
        null;
      return { ...slot, filament };
    });
  }, [slice, filaments, mappedIds]);

  const cost = useMemo(() => {
    if (!slice) return null;
    return computeCost(
      {
        slots: rows.map((row) => ({
          slot: row.slot,
          modelGrams: row.modelGrams,
          purgeGrams: row.purgeGrams,
          costPerKgCents:
            row.filament?.costPerKgCents ?? pricing.default_filament_cost_per_kg_cents,
        })),
        printSeconds: slice.printSeconds,
        licenseCentsPerUnit,
      },
      pricing,
    );
  }, [slice, rows, pricing, licenseCentsPerUnit]);

  const quotes = cost ? priceAllChannels(cost.costCents, pricing) : [];

  const slice_ = () =>
    startTransition(async () => {
      const result = await requestSliceAction({ modelId, versionId });
      setNotice(result.message);
    });

  if (!slice || !cost) {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Todavía no hay rebanado para esta versión. Los gramos, la purga y el tiempo salen de
          OrcaSlicer con el perfil {profileName ? `«${profileName}»` : "por defecto"}.
        </p>
        <Button type="button" size="sm" onClick={slice_} disabled={pending}>
          {pending ? "Encolando…" : "Rebanar versión"}
        </Button>
        {notice ? <p className="text-muted-foreground">{notice}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4 text-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 pr-2 font-medium">Ranura</th>
              <th className="py-1 pr-2 font-medium">Filamento</th>
              <th className="py-1 pr-2 text-right font-medium">Pieza</th>
              <th className="py-1 pr-2 text-right font-medium">Purga</th>
              <th className="py-1 text-right font-medium">Existencia</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((row) => {
              const need = (row.modelGrams + row.purgeGrams) * qty;
              const short =
                row.filament?.stock_g !== null &&
                row.filament?.stock_g !== undefined &&
                row.filament.stock_g < need;
              return (
                <tr key={row.slot} className="border-t">
                  <td className="py-1.5 pr-2">{row.slot}</td>
                  <td className="py-1.5 pr-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="size-3 rounded-full border"
                        style={{ background: row.filament?.hex ?? "#CDD5DD" }}
                        aria-hidden
                      />
                      {row.filament?.name ?? "Sin asignar"}
                      {row.parts.length ? (
                        <span className="text-xs text-muted-foreground">
                          ({row.parts.join(", ")})
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className="py-1.5 pr-2 text-right">{grams(row.modelGrams)}</td>
                  <td className="py-1.5 pr-2 text-right">{grams(row.purgeGrams)}</td>
                  <td
                    className={`py-1.5 text-right ${short ? "font-medium text-destructive" : ""}`}
                  >
                    {row.filament?.stock_g === null || row.filament?.stock_g === undefined
                      ? "—"
                      : grams(row.filament.stock_g)}
                    {short ? " · falta" : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Total con merma</dt>
          <dd className="font-medium">{grams(cost.grams.total)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Purga</dt>
          <dd className="font-medium">{grams(cost.grams.purge)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Tiempo</dt>
          <dd className="font-medium">{duration(slice.printSeconds)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Cambios de color</dt>
          <dd className="font-medium">{slice.colorChanges}</dd>
        </div>
      </dl>

      <div>
        <h4 className="mb-1 text-xs font-medium text-muted-foreground">Costo por pieza</h4>
        <dl className="grid grid-cols-[1fr_auto] gap-y-0.5 tabular-nums">
          <dt>Filamento (pieza + purga + {pricing.waste_pct}% merma)</dt>
          <dd className="text-right">{formatPesos(cost.filamentCents)}</dd>
          <dt>Máquina ({formatPesos(pricing.machine_rate_cents_per_hour)}/h)</dt>
          <dd className="text-right">{formatPesos(cost.machineCents)}</dd>
          <dt>Trabajo</dt>
          <dd className="text-right">{formatPesos(cost.laborCents)}</dd>
          <dt>Licencia</dt>
          <dd className="text-right">{formatPesos(cost.licenseCents)}</dd>
          <dt className="border-t pt-1 font-medium">Costo total</dt>
          <dd className="border-t pt-1 text-right font-medium">{formatPesos(cost.costCents)}</dd>
        </dl>
      </div>

      <div>
        <div className="mb-1 flex items-center gap-2">
          <h4 className="text-xs font-medium text-muted-foreground">
            Precio sugerido (margen {pricing.margin_pct}%)
          </h4>
          <label className="ml-auto flex items-center gap-1.5 text-xs">
            Cantidad
            <Input
              type="number"
              min={1}
              max={500}
              value={qty}
              onChange={(event) =>
                setQty(Math.max(1, Math.min(500, Number(event.target.value) || 1)))
              }
              className="h-7 w-16"
            />
          </label>
        </div>
        <table className="w-full text-left tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">Canal</th>
              <th className="py-1 text-right font-medium">
                Precio sugerido{qty > 1 ? ` × ${qty}` : ""}
              </th>
              <th className="py-1 text-right font-medium">Comisión</th>
              <th className="py-1 text-right font-medium">Ganancia</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((quote) => {
              const total = forQuantity(quote, cost.costCents, qty);
              return (
                <tr key={quote.channel} className="border-t">
                  <td className="py-1">{channelLabels[quote.channel]}</td>
                  <td className="py-1 text-right font-medium">{formatPesos(total.priceCents)}</td>
                  <td className="py-1 text-right">{formatPesos(total.commissionCents)}</td>
                  <td className="py-1 text-right">
                    {formatPesos(total.profitCents)}
                    {quote.profitPctOnCost !== null ? (
                      <span className="text-muted-foreground"> · {quote.profitPctOnCost}%</span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>
          {slice.source === "orcaslicer"
            ? "Rebanado con OrcaSlicer"
            : slice.source === "estimate"
              ? "Estimación sin rebanar"
              : "Datos capturados a mano"}{" "}
          ·{" "}
          {new Date(slice.createdAt).toLocaleString("es-MX", {
            timeZone: "America/Mexico_City",
            dateStyle: "short",
            timeStyle: "short",
          })}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="ml-auto h-7"
          onClick={slice_}
          disabled={pending}
        >
          Volver a rebanar
        </Button>
        {notice ? <span className="w-full">{notice}</span> : null}
      </div>
    </div>
  );
}
