"use client";

import {
  channelLabels,
  energyCentsPerHour,
  formatPesos,
  roundingLabels,
  roundingModes,
  salesChannels,
  withMachineRate,
  type PricingSettings,
  type RoundingMode,
} from "@impresiones/shared";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";

import { savePricingSettingsAction, type SettingsResult } from "@/app/admin/configuracion/actions";
import { Button } from "@/components/admin/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  FieldHint,
  Label,
  NativeSelect,
} from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { computeCost, priceAllChannels } from "@/lib/pricing";

type NumberKey = {
  [K in keyof PricingSettings]: PricingSettings[K] extends number ? K : never;
}[keyof PricingSettings];

type Field = {
  key: NumberKey;
  label: string;
  hint: string;
  money?: boolean;
  step?: number;
  suffix?: string;
};

const groups: { title: string; fields: Field[]; machine?: boolean }[] = [
  {
    title: "Máquina y energía",
    machine: true,
    fields: [
      {
        key: "printer_power_watts",
        label: "Consumo de la impresora",
        hint: "Promedio mientras imprime, no el máximo de la etiqueta. Mídelo con un enchufe medidor para afinarlo.",
        step: 5,
        suffix: "W",
      },
      {
        key: "electricity_cents_per_kwh",
        label: "Precio de la luz",
        hint: "Lo que pagas por kWh según tu recibo de CFE.",
        money: true,
        suffix: "/kWh",
      },
      {
        key: "machine_wear_cents_per_hour",
        label: "Desgaste de máquina por hora",
        hint: "Lo que queda de la tarifa de $15.00/h después de la luz: boquilla, cama, mantenimiento y amortización.",
        money: true,
        suffix: "/h",
      },
    ],
  },
  {
    title: "Trabajo",
    fields: [
      {
        key: "labor_rate_cents_per_min",
        label: "Costo de trabajo por minuto",
        hint: "Lo que vale un minuto de tu tiempo preparando, retirando y empacando.",
        money: true,
        suffix: "/min",
      },
      {
        key: "default_post_minutes",
        label: "Minutos de postproceso por pieza",
        hint: "Retirar soportes, limpiar y empacar. Se usa si el producto no define otro.",
        step: 1,
        suffix: "min",
      },
      {
        key: "default_design_minutes",
        label: "Minutos de diseño por pieza",
        hint: "Para piezas personalizadas que requieren ajuste manual. Normalmente 0.",
        step: 1,
        suffix: "min",
      },
    ],
  },
  {
    title: "Filamento",
    fields: [
      {
        key: "waste_pct",
        label: "Merma",
        hint: "Porcentaje extra sobre pieza + purga por impresiones fallidas, pruebas y restos de carrete.",
        step: 0.5,
        suffix: "%",
      },
      {
        key: "default_filament_cost_per_kg_cents",
        label: "Costo por kg si falta",
        hint: "Se usa cuando un filamento no tiene costo capturado en Inventario.",
        money: true,
        suffix: "/kg",
      },
      {
        key: "default_density_g_cm3",
        label: "Densidad por defecto",
        hint: "PLA ≈ 1.24 g/cm³, PETG ≈ 1.27. Solo para la cotización por volumen.",
        step: 0.01,
        suffix: "g/cm³",
      },
    ],
  },
  {
    title: "Margen y precio",
    fields: [
      {
        key: "margin_pct",
        label: "Margen sobre costo",
        hint: "120% significa que el precio base es 2.2 veces el costo.",
        step: 1,
        suffix: "%",
      },
      {
        key: "min_order_cents",
        label: "Precio mínimo por pieza",
        hint: "Ninguna pieza se vende por debajo de esto, aunque el costo sea bajo.",
        money: true,
      },
      {
        key: "cost_overrun_review_pct",
        label: "Revisión por sobrecosto",
        hint: "Si el costo real de un pedido personalizado supera la referencia por más de este porcentaje, se marca para revisión. El cliente nunca paga más.",
        step: 1,
        suffix: "%",
      },
    ],
  },
  {
    title: "Cotización instantánea por volumen",
    fields: [
      {
        key: "quote_fill_factor",
        label: "Factor de llenado",
        hint: "Gramos ≈ volumen × densidad × factor. Se recalibra solo con los rebanados reales.",
        step: 0.01,
      },
      {
        key: "quote_seconds_per_gram",
        label: "Segundos por gramo",
        hint: "Tiempo de impresión aproximado por gramo de pieza.",
        step: 1,
        suffix: "s/g",
      },
      {
        key: "quote_range_pct",
        label: "Rango de la cotización",
        hint: "Se muestra un rango de ± este porcentaje porque no se ha rebanado.",
        step: 1,
        suffix: "%",
      },
    ],
  },
];

const example = { modelGrams: [12, 2.4], purgeGrams: [0, 3.8], printSeconds: 85 * 60 };

export function PricingForm({
  initial,
  filamentCostPerKgCents,
}: {
  initial: PricingSettings;
  filamentCostPerKgCents: number;
}) {
  const [values, setValues] = useState(initial);
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [pending, startTransition] = useTransition();
  const setNumber = (key: NumberKey, value: number) =>
    setValues((current) => ({ ...current, [key]: value }));

  // La tarifa de máquina no se captura: es desgaste + energía. El servidor la recalcula igual al guardar.
  const priced = useMemo(() => withMachineRate(values), [values]);

  const preview = useMemo(() => {
    const cost = computeCost(
      {
        slots: example.modelGrams.map((grams, index) => ({
          slot: index + 1,
          modelGrams: grams,
          purgeGrams: example.purgeGrams[index] ?? 0,
          costPerKgCents: filamentCostPerKgCents || values.default_filament_cost_per_kg_cents,
        })),
        printSeconds: example.printSeconds,
      },
      priced,
    );
    return { cost, prices: priceAllChannels(cost.costCents, priced) };
  }, [priced, values.default_filament_cost_per_kg_cents, filamentCostPerKgCents]);

  return (
    <form
      className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => setResult(await savePricingSettingsAction(values)));
      }}
    >
      <div className="flex flex-col gap-4">
        {groups.map((group) => (
          <Card key={group.title}>
            <CardTitle className="mb-3">{group.title}</CardTitle>
            <div className="grid gap-4 md:grid-cols-2">
              {group.fields.map((field) => (
                <Label key={field.key}>
                  {field.label}
                  <span className="flex items-center gap-2">
                    {field.money ? <span className="text-muted-foreground">$</span> : null}
                    <Input
                      type="number"
                      min={0}
                      step={field.money ? 0.01 : (field.step ?? 1)}
                      value={field.money ? values[field.key] / 100 : values[field.key]}
                      onChange={(event) => {
                        const raw = Number(event.target.value);
                        if (!Number.isFinite(raw)) return;
                        setNumber(field.key, field.money ? Math.round(raw * 100) : raw);
                      }}
                    />
                    {field.suffix ? (
                      <span className="shrink-0 text-xs text-muted-foreground">{field.suffix}</span>
                    ) : null}
                  </span>
                  <FieldHint>{field.hint}</FieldHint>
                </Label>
              ))}
            </div>
            {group.machine ? (
              <p className="mt-4 rounded-md bg-muted px-3 py-2 font-mono text-xs text-muted-foreground tabular-nums">
                tarifa de máquina = desgaste + (watts ÷ 1,000) × $/kWh ={" "}
                {formatPesos(values.machine_wear_cents_per_hour)} +{" "}
                {formatPesos(Math.round(energyCentsPerHour(values)))} ={" "}
                <span className="font-semibold text-foreground">
                  {formatPesos(priced.machine_rate_cents_per_hour)}/h
                </span>
              </p>
            ) : null}
          </Card>
        ))}
        <Card>
          <CardTitle className="mb-3">Comisiones por canal</CardTitle>
          <div className="grid gap-4 sm:grid-cols-3">
            {salesChannels.map((channel) => (
              <Label key={channel}>
                {channelLabels[channel]}
                <span className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    value={values.channels[channel]}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        channels: {
                          ...current.channels,
                          [channel]: Number(event.target.value) || 0,
                        },
                      }))
                    }
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </span>
              </Label>
            ))}
          </div>
          <FieldHint className="mt-2 block">
            El precio del canal se sube para que, después de la comisión, te quede el mismo neto.
          </FieldHint>
          <Label className="mt-4 max-w-xs">
            Redondeo
            <NativeSelect
              value={values.rounding}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  rounding: event.target.value as RoundingMode,
                }))
              }
            >
              {roundingModes.map((mode) => (
                <option key={mode} value={mode}>
                  {roundingLabels[mode]}
                </option>
              ))}
            </NativeSelect>
          </Label>
        </Card>
      </div>

      <aside className="xl:sticky xl:top-16 xl:self-start">
        <Card>
          <CardHeader
            title="Ejemplo en vivo"
            description={`Adorno de 2 colores: ${example.modelGrams[0]} g + ${example.modelGrams[1]} g de pieza, ${example.purgeGrams[1]} g de purga, ${example.printSeconds / 60} min.`}
          />
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 text-sm tabular-nums">
            <dt>Filamento ({preview.cost.grams.total.toFixed(1)} g)</dt>
            <dd className="text-right">{formatPesos(preview.cost.filamentCents)}</dd>
            <dt>Energía</dt>
            <dd className="text-right">{formatPesos(preview.cost.energyCents)}</dd>
            <dt>Desgaste de máquina</dt>
            <dd className="text-right">{formatPesos(preview.cost.wearCents)}</dd>
            <dt>Trabajo</dt>
            <dd className="text-right">{formatPesos(preview.cost.laborCents)}</dd>
            <dt className="border-t pt-1 font-medium">Costo</dt>
            <dd className="border-t pt-1 text-right font-medium">
              {formatPesos(preview.cost.costCents)}
            </dd>
          </dl>
          <table className="mt-4 w-full text-sm tabular-nums">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-medium">Canal</th>
                <th className="py-1 text-right font-medium">Precio sugerido</th>
                <th className="py-1 text-right font-medium">Ganancia</th>
              </tr>
            </thead>
            <tbody>
              {preview.prices.map((price) => (
                <tr key={price.channel} className="border-t">
                  <td className="py-1">{channelLabels[price.channel]}</td>
                  <td className="py-1 text-right font-medium">{formatPesos(price.priceCents)}</td>
                  <td className="py-1 text-right">
                    {formatPesos(price.profitCents)}
                    {price.profitPctOnCost !== null ? (
                      <span className="text-muted-foreground"> · {price.profitPctOnCost}%</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Guardando…" : "Guardar costos"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setValues(initial)}
              disabled={pending}
            >
              Deshacer cambios
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Para probar otra pieza sin guardar nada, usa la{" "}
            <Link href="/admin/calculadora" className="underline underline-offset-2">
              calculadora
            </Link>
            .
          </p>
          {result ? (
            <div
              className={`mt-2 text-sm ${result.ok ? "text-muted-foreground" : "text-destructive"}`}
              role="status"
            >
              <p>{result.message}</p>
              {result.errors?.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </div>
          ) : null}
        </Card>
      </aside>
    </form>
  );
}
