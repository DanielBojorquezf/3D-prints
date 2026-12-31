"use client";

import {
  channelLabels,
  formatPesos,
  roundingLabels,
  roundingModes,
  salesChannels,
  type PricingSettings,
  type RoundingMode,
  type SalesChannel,
} from "@impresiones/shared";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/admin/ui/button";
import {
  Card,
  CardHeader,
  Label,
  NativeSelect,
  PageHeader,
  Swatch,
} from "@/components/admin/ui/form-controls";
import { NumberField, centsToText, toCents, toNumber } from "@/components/admin/ui/number-field";
import {
  calculate,
  calculatorDefaults,
  calculatorTotals,
  costShares,
  type CalculatorInput,
} from "@/lib/pricing/calculator";
import { cn } from "@/lib/utils";

export type CalculatorFilament = { id: string; label: string; hex: string; costPerKgCents: number };

type MaterialRow = {
  key: number;
  filamentId: string;
  costPerKg: string;
  modelGrams: string;
  purgeGrams: string;
};

type Form = {
  materials: MaterialRow[];
  hours: string;
  minutes: string;
  qty: string;
  designMinutes: string;
  postMinutes: string;
  laborRate: string;
  watts: string;
  kwh: string;
  machineRate: string;
  packaging: string;
  hardware: string;
  other: string;
  license: string;
  waste: string;
  margin: string;
  minPrice: string;
  rounding: RoundingMode;
};

type TextKey = Exclude<keyof Form, "materials" | "rounding">;

const MAX_COLORS = 4;
const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const n = (value: number) => number.format(value);

const shareStyles = {
  material: { label: "Material", className: "bg-[#0b1b35]" },
  energy: { label: "Energía", className: "bg-[#fb7503]" },
  wear: { label: "Desgaste", className: "bg-[#52607a]" },
  labor: { label: "Trabajo", className: "bg-[#9aa6ba]" },
  extras: { label: "Extras", className: "bg-[#d6dbe4]" },
} as const;

function materialRow(
  key: number,
  pricing: PricingSettings,
  filament: CalculatorFilament | undefined,
  grams = "",
): MaterialRow {
  return {
    key,
    filamentId: filament?.id ?? "",
    costPerKg: centsToText(filament?.costPerKgCents || pricing.default_filament_cost_per_kg_cents),
    modelGrams: grams,
    purgeGrams: "0",
  };
}

function initialForm(pricing: PricingSettings, filaments: CalculatorFilament[]): Form {
  const defaults = calculatorDefaults(pricing);
  return {
    materials: [materialRow(1, pricing, filaments[0], "30")],
    hours: "1",
    minutes: "30",
    qty: "1",
    designMinutes: String(defaults.designMinutes),
    postMinutes: String(defaults.postMinutes),
    laborRate: centsToText(defaults.laborRateCentsPerMin),
    watts: String(defaults.printerPowerWatts),
    kwh: centsToText(defaults.electricityCentsPerKwh),
    machineRate: centsToText(defaults.machineRateCentsPerHour),
    packaging: "0",
    hardware: "0",
    other: "0",
    license: "0",
    waste: String(defaults.wastePct),
    margin: String(defaults.marginPct),
    minPrice: centsToText(defaults.minPriceCents),
    rounding: defaults.rounding,
  };
}

function toInput(form: Form): CalculatorInput {
  return {
    materials: form.materials.map((row) => ({
      modelGrams: toNumber(row.modelGrams),
      purgeGrams: toNumber(row.purgeGrams),
      costPerKgCents: toCents(row.costPerKg),
    })),
    printMinutes: toNumber(form.hours) * 60 + toNumber(form.minutes),
    qty: toNumber(form.qty),
    designMinutes: toNumber(form.designMinutes),
    postMinutes: toNumber(form.postMinutes),
    laborRateCentsPerMin: toCents(form.laborRate),
    printerPowerWatts: toNumber(form.watts),
    electricityCentsPerKwh: toCents(form.kwh),
    machineRateCentsPerHour: toCents(form.machineRate),
    packagingCents: toCents(form.packaging),
    hardwareCents: toCents(form.hardware),
    otherCents: toCents(form.other),
    licenseCents: toCents(form.license),
    wastePct: toNumber(form.waste),
    marginPct: toNumber(form.margin),
    minPriceCents: toCents(form.minPrice),
    rounding: form.rounding,
  };
}

/** Fórmula general de una sección, tal como se escribe en papel. */
function Formula({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
      {children}
    </p>
  );
}

/** Renglón del resultado: concepto, la fórmula con los números puestos y el importe. */
function Line({
  label,
  formula,
  value,
  strong = false,
}: {
  label: string;
  formula?: ReactNode;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={cn("py-2", strong && "border-t border-foreground/15 pt-3")}>
      <div className="flex items-baseline justify-between gap-3">
        <dt className={cn("text-sm", strong && "font-semibold")}>{label}</dt>
        <dd
          className={cn("text-sm tabular-nums", strong ? "text-base font-semibold" : "font-medium")}
        >
          {value}
        </dd>
      </div>
      {formula ? (
        <p className="mt-0.5 font-mono text-xs leading-relaxed text-muted-foreground tabular-nums">
          {formula}
        </p>
      ) : null}
    </div>
  );
}

export function CostCalculator({
  pricing,
  filaments,
  canEditSettings,
}: {
  pricing: PricingSettings;
  filaments: CalculatorFilament[];
  canEditSettings: boolean;
}) {
  const [form, setForm] = useState(() => initialForm(pricing, filaments));
  const [channel, setChannel] = useState<SalesChannel>("web");
  const [copied, setCopied] = useState(false);

  const setText = (key: TextKey) => (value: string) => {
    setCopied(false);
    setForm((current) => ({ ...current, [key]: value }));
  };
  const setMaterial = (key: number, patch: Partial<MaterialRow>) => {
    setCopied(false);
    setForm((current) => ({
      ...current,
      materials: current.materials.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }));
  };
  const addMaterial = () =>
    setForm((current) => {
      if (current.materials.length >= MAX_COLORS) return current;
      const key = Math.max(0, ...current.materials.map((row) => row.key)) + 1;
      const unused = filaments.find(
        (filament) => !current.materials.some((row) => row.filamentId === filament.id),
      );
      return {
        ...current,
        materials: [...current.materials, materialRow(key, pricing, unused ?? filaments[0])],
      };
    });
  const removeMaterial = (key: number) =>
    setForm((current) =>
      current.materials.length <= 1
        ? current
        : { ...current, materials: current.materials.filter((row) => row.key !== key) },
    );

  const input = useMemo(() => toInput(form), [form]);
  const result = useMemo(() => calculate(input, pricing), [input, pricing]);
  const { cost, settings } = result;
  const { quote, totals } = calculatorTotals(result, channel);
  const shares = costShares(cost);

  const hours = input.printMinutes / 60;
  const kilowatts = settings.printer_power_watts / 1000;
  const wasteFactor = 1 + settings.waste_pct / 100;
  const laborMinutes = input.designMinutes + input.postMinutes;
  const extrasTotal = cost.extrasCents + cost.licenseCents;
  const withMargin = Math.round(cost.costCents * (1 + settings.margin_pct / 100));
  const minimumApplies = quote.baseCents > withMargin;
  const pct = (value: number | null) => (value === null ? null : `${n(value)}%`);

  const summary = [
    `Cotización · ${result.qty} ${result.qty === 1 ? "pieza" : "piezas"} · ${n(hours)} h de impresión`,
    `Material (${n(cost.grams.total)} g con merma): ${formatPesos(cost.filamentCents)}`,
    `Energía: ${formatPesos(cost.energyCents)}`,
    `Desgaste de máquina: ${formatPesos(cost.wearCents)}`,
    `Trabajo: ${formatPesos(cost.laborCents)}`,
    `Extras: ${formatPesos(extrasTotal)}`,
    `Costo por pieza: ${formatPesos(cost.costCents)}`,
    `Precio sugerido por pieza (${channelLabels[channel]}): ${formatPesos(quote.priceCents)}`,
    `Ganancia por pieza: ${formatPesos(quote.profitCents)}${
      quote.profitPctOnCost !== null ? ` (${n(quote.profitPctOnCost)}% sobre el costo)` : ""
    }${quote.profitPctOnNet !== null ? ` · ${n(quote.profitPctOnNet)}% del neto` : ""}`,
    ...(result.qty > 1
      ? [
          `Total por ${result.qty} piezas: ${formatPesos(totals.priceCents)} (ganancia ${formatPesos(totals.profitCents)})`,
        ]
      : []),
  ].join("\n");

  return (
    <>
      <PageHeader
        title="Calculadora de costos"
        description="Escribe lo que pesa y lo que tarda la pieza. Cada renglón muestra su fórmula con tus números, para que sepas de dónde sale el precio."
        actions={
          <>
            {canEditSettings ? (
              <Button variant="outline" asChild>
                <Link href="/admin/configuracion/costos">Editar valores guardados</Link>
              </Button>
            ) : null}
            <Button
              variant="outline"
              onClick={() => {
                setCopied(false);
                setForm(initialForm(pricing, filaments));
              }}
            >
              Restablecer valores
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(380px,440px)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader
              title="Material"
              description="Los gramos de la pieza y de la purga salen de Bambu Studio después de rebanar. El costo es (pieza + purga) × precio del kilo, más la merma."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={addMaterial}
                  disabled={form.materials.length >= MAX_COLORS}
                >
                  <Plus aria-hidden />
                  Agregar color
                </Button>
              }
            />
            <Formula>material = (pieza g + purga g) × $/kg ÷ 1,000 × (1 + merma)</Formula>
            <ul className="mt-4 flex flex-col gap-4">
              {form.materials.map((row, index) => {
                const filament = filaments.find((item) => item.id === row.filamentId);
                return (
                  <li
                    key={row.key}
                    className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))_auto]"
                  >
                    <Label className="col-span-2 sm:col-span-1">
                      <span>Color {index + 1}</span>
                      <span className="flex items-center gap-2">
                        <Swatch hex={filament?.hex} className="size-5" />
                        <NativeSelect
                          value={row.filamentId}
                          onChange={(event) => {
                            const next = filaments.find((item) => item.id === event.target.value);
                            setMaterial(row.key, {
                              filamentId: event.target.value,
                              ...(next
                                ? {
                                    costPerKg: centsToText(
                                      next.costPerKgCents ||
                                        pricing.default_filament_cost_per_kg_cents,
                                    ),
                                  }
                                : {}),
                            });
                          }}
                        >
                          {filaments.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                          <option value="">Otro filamento</option>
                        </NativeSelect>
                      </span>
                    </Label>
                    <NumberField
                      label="Costo por kg"
                      prefix="$"
                      value={row.costPerKg}
                      onValueChange={(value) =>
                        setMaterial(row.key, { costPerKg: value, filamentId: "" })
                      }
                    />
                    <NumberField
                      label="Pieza"
                      suffix="g"
                      value={row.modelGrams}
                      onValueChange={(value) => setMaterial(row.key, { modelGrams: value })}
                    />
                    <NumberField
                      label="Purga"
                      suffix="g"
                      value={row.purgeGrams}
                      onValueChange={(value) => setMaterial(row.key, { purgeGrams: value })}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeMaterial(row.key)}
                      disabled={form.materials.length <= 1}
                      aria-label={`Quitar el color ${index + 1}`}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-3">
              <NumberField
                label="Merma"
                suffix="%"
                value={form.waste}
                onValueChange={setText("waste")}
                hint="Impresiones fallidas, pruebas y restos de carrete."
              />
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Impresión y energía"
              description="El tiempo sale del rebanado. Cada hora de impresora se cobra a una tarifa todo incluido: luz y uso de la máquina."
            />
            <Formula>
              máquina = horas × $/h · energía = horas × (watts ÷ 1,000) × $/kWh · desgaste = máquina
              − energía
            </Formula>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NumberField
                label="Horas de impresión"
                suffix="h"
                value={form.hours}
                onValueChange={setText("hours")}
              />
              <NumberField
                label="Minutos"
                suffix="min"
                value={form.minutes}
                onValueChange={setText("minutes")}
              />
              <NumberField
                label="Piezas iguales"
                suffix="pzas"
                value={form.qty}
                onValueChange={setText("qty")}
                inputMode="numeric"
              />
              <NumberField
                label="Consumo de la impresora"
                suffix="W"
                value={form.watts}
                onValueChange={setText("watts")}
                hint="Promedio mientras imprime, no el máximo de la etiqueta."
              />
              <NumberField
                label="Precio de la luz"
                prefix="$"
                suffix="/kWh"
                value={form.kwh}
                onValueChange={setText("kwh")}
                hint="Viene en tu recibo de CFE."
              />
              <NumberField
                label="Impresora y energía"
                prefix="$"
                suffix="/h"
                value={form.machineRate}
                onValueChange={setText("machineRate")}
                hint="Tarifa todo incluido: luz más uso de la P2S."
              />
            </div>
            <p className="mt-3 font-mono text-xs text-muted-foreground tabular-nums">
              {formatPesos(settings.machine_rate_cents_per_hour)}/h ={" "}
              {formatPesos(
                settings.machine_rate_cents_per_hour - settings.machine_wear_cents_per_hour,
              )}{" "}
              de luz + {formatPesos(settings.machine_wear_cents_per_hour)} de uso de máquina
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Trabajo"
              description="Tu tiempo también cuesta: preparar el archivo, retirar la pieza, limpiar y empacar."
            />
            <Formula>trabajo = (min de diseño + min de postproceso) × $/min</Formula>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NumberField
                label="Diseño o ajuste"
                suffix="min"
                value={form.designMinutes}
                onValueChange={setText("designMinutes")}
              />
              <NumberField
                label="Postproceso"
                suffix="min"
                value={form.postMinutes}
                onValueChange={setText("postMinutes")}
              />
              <NumberField
                label="Costo de tu tiempo"
                prefix="$"
                suffix="/min"
                value={form.laborRate}
                onValueChange={setText("laborRate")}
              />
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Extras"
              description="Gastos directos de cada pieza que no son filamento ni tiempo."
            />
            <Formula>extras = empaque + herrajes + otros + licencia</Formula>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <NumberField
                label="Empaque"
                prefix="$"
                value={form.packaging}
                onValueChange={setText("packaging")}
                hint="Caja, bolsa, etiqueta."
              />
              <NumberField
                label="Herrajes"
                prefix="$"
                value={form.hardware}
                onValueChange={setText("hardware")}
                hint="Argollas, imanes, tornillos."
              />
              <NumberField
                label="Otros"
                prefix="$"
                value={form.other}
                onValueChange={setText("other")}
                hint="Pegamento, lija, pintura."
              />
              <NumberField
                label="Licencia del modelo"
                prefix="$"
                value={form.license}
                onValueChange={setText("license")}
                hint="Pago por pieza al diseñador."
              />
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Margen y precio"
              description="El precio del canal sube lo necesario para que, después de la comisión, te quede lo mismo."
            />
            <Formula>
              precio = redondeo( máx(costo × (1 + margen), mínimo) ÷ (1 − comisión) )
            </Formula>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NumberField
                label="Margen sobre el costo"
                suffix="%"
                value={form.margin}
                onValueChange={setText("margin")}
              />
              <NumberField
                label="Precio mínimo por pieza"
                prefix="$"
                value={form.minPrice}
                onValueChange={setText("minPrice")}
              />
              <Label className="col-span-2 sm:col-span-1">
                Redondeo
                <NativeSelect
                  value={form.rounding}
                  onChange={(event) =>
                    setForm((current) => ({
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
            </div>
          </Card>
        </div>

        <section
          id="resultado"
          aria-label="Resultado"
          className="flex min-w-0 scroll-mt-16 flex-col gap-4 xl:sticky xl:top-16"
        >
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">Precio sugerido</p>
                <p className="mt-1 text-4xl leading-none font-semibold tracking-tight tabular-nums">
                  {formatPesos(quote.priceCents)}
                </p>
              </div>
              <Label className="w-44">
                <span className="sr-only">Canal de venta</span>
                <NativeSelect
                  value={channel}
                  onChange={(event) => setChannel(event.target.value as SalesChannel)}
                >
                  {salesChannels.map((item) => (
                    <option key={item} value={item}>
                      {channelLabels[item]}
                    </option>
                  ))}
                </NativeSelect>
              </Label>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">Costo por pieza</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums">
                  {formatPesos(cost.costCents)}
                </p>
              </div>
              <div className="rounded-lg bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">Ganancia por pieza</p>
                <p
                  className={cn(
                    "mt-0.5 text-lg font-semibold tabular-nums",
                    quote.profitCents < 0 ? "text-destructive" : "text-success",
                  )}
                >
                  {formatPesos(quote.profitCents)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {pct(quote.profitPctOnCost)
                    ? `${pct(quote.profitPctOnCost)} sobre el costo`
                    : "Sin costo"}
                  {pct(quote.profitPctOnNet) ? ` · ${pct(quote.profitPctOnNet)} del neto` : ""}
                </p>
              </div>
            </div>

            {shares.length > 0 ? (
              <>
                <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  {shares.map((share) => (
                    <span
                      key={share.key}
                      className={shareStyles[share.key].className}
                      style={{ width: `${share.pct}%` }}
                    />
                  ))}
                </div>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {shares.map((share) => (
                    <li key={share.key} className="flex items-center gap-1.5">
                      <span
                        className={cn("size-2 rounded-full", shareStyles[share.key].className)}
                        aria-hidden
                      />
                      {shareStyles[share.key].label}{" "}
                      <span className="tabular-nums">{n(share.pct)}%</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            <dl className="mt-4 divide-y border-t">
              <Line
                label="Material"
                value={formatPesos(cost.filamentCents)}
                formula={cost.slots.map((slot, index) => (
                  <span key={slot.slot} className="block">
                    {cost.slots.length > 1 ? `Color ${index + 1}: ` : ""}({n(slot.modelGrams)} g +{" "}
                    {n(slot.purgeGrams)} g) × {formatPesos(slot.costPerKgCents)}/kg ÷ 1,000 ×{" "}
                    {n(wasteFactor)} = {formatPesos(slot.costCents)}
                  </span>
                ))}
              />
              <Line
                label="Impresora y energía"
                value={formatPesos(cost.machineCents)}
                formula={`${n(hours)} h × ${formatPesos(settings.machine_rate_cents_per_hour)}/h`}
              />
              <Line
                label="Energía"
                value={formatPesos(cost.energyCents)}
                formula={`${n(hours)} h × ${n(kilowatts)} kW × ${formatPesos(settings.electricity_cents_per_kwh)}/kWh`}
              />
              <Line
                label="Desgaste de máquina"
                value={formatPesos(cost.wearCents)}
                formula={`${formatPesos(cost.machineCents)} − ${formatPesos(cost.energyCents)}`}
              />
              <Line
                label="Trabajo"
                value={formatPesos(cost.laborCents)}
                formula={`${n(laborMinutes)} min (${n(input.designMinutes)} de diseño + ${n(input.postMinutes)} de postproceso) × ${formatPesos(settings.labor_rate_cents_per_min)}/min`}
              />
              <Line
                label="Extras"
                value={formatPesos(extrasTotal)}
                formula={`${formatPesos(input.packagingCents)} + ${formatPesos(input.hardwareCents)} + ${formatPesos(input.otherCents)} + ${formatPesos(cost.licenseCents)}`}
              />
              <Line
                strong
                label="Costo por pieza"
                value={formatPesos(cost.costCents)}
                formula="material + impresora y energía + trabajo + extras"
              />
              <Line
                label="Precio base"
                value={formatPesos(quote.baseCents)}
                formula={
                  minimumApplies
                    ? `${formatPesos(cost.costCents)} × ${n(1 + settings.margin_pct / 100)} = ${formatPesos(withMargin)}; se usa el mínimo de ${formatPesos(settings.min_order_cents)}`
                    : `${formatPesos(cost.costCents)} × (1 + ${n(settings.margin_pct)}%)`
                }
              />
              <Line
                label={`Precio en ${channelLabels[channel]}`}
                value={formatPesos(quote.priceCents)}
                formula={`${formatPesos(quote.baseCents)} ÷ (1 − ${n(quote.commissionPct)}%), ${roundingLabels[settings.rounding].replace(/ \(.*\)$/, "").toLowerCase()}`}
              />
              <Line
                label="Comisión del canal"
                value={`− ${formatPesos(quote.commissionCents)}`}
                formula={`${formatPesos(quote.priceCents)} × ${n(quote.commissionPct)}%`}
              />
              <Line
                strong
                label="Ganancia por pieza"
                value={`${formatPesos(quote.profitCents)}${
                  quote.profitPctOnCost !== null ? ` · ${n(quote.profitPctOnCost)}%` : ""
                }`}
                formula={`${formatPesos(quote.priceCents)} − ${formatPesos(quote.commissionCents)} − ${formatPesos(cost.costCents)}${
                  quote.profitPctOnCost !== null
                    ? ` · ${formatPesos(quote.profitCents)} ÷ ${formatPesos(cost.costCents)}`
                    : ""
                }`}
              />
            </dl>

            {result.qty > 1 ? (
              <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm tabular-nums">
                Por {result.qty} piezas: cobras{" "}
                <span className="font-medium">{formatPesos(totals.priceCents)}</span>, cuestan{" "}
                {formatPesos(totals.costCents)} y ganas{" "}
                <span className="font-medium">{formatPesos(totals.profitCents)}</span>
                {quote.profitPctOnCost !== null
                  ? ` (${n(quote.profitPctOnCost)}% sobre el costo)`
                  : ""}
                .
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(summary);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                Copiar resumen
              </Button>
              <p role="status" className="text-sm text-muted-foreground">
                {copied ? "Resumen copiado." : ""}
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Precio por canal" description="Mismo costo, distinta comisión." />
            <table className="mt-3 w-full text-sm tabular-nums">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-1.5 text-left font-medium">Canal</th>
                  <th className="py-1.5 text-right font-medium">Comisión</th>
                  <th className="py-1.5 text-right font-medium">Precio sugerido</th>
                  <th className="py-1.5 text-right font-medium">Ganancia</th>
                  <th className="py-1.5 text-right font-medium">%</th>
                </tr>
              </thead>
              <tbody>
                {result.prices.map((price) => (
                  <tr
                    key={price.channel}
                    className={cn("border-t", price.channel === channel && "font-medium")}
                  >
                    <td className="py-1.5">{channelLabels[price.channel]}</td>
                    <td className="py-1.5 text-right text-muted-foreground">
                      {n(price.commissionPct)}%
                    </td>
                    <td className="py-1.5 text-right">{formatPesos(price.priceCents)}</td>
                    <td className="py-1.5 text-right">{formatPesos(price.profitCents)}</td>
                    <td className="py-1.5 text-right text-muted-foreground">
                      {price.profitPctOnCost !== null ? `${n(price.profitPctOnCost)}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">
              Los precios no incluyen impuestos. Lo que cambies aquí no se guarda: sirve para probar
              escenarios.
            </p>
          </Card>
        </section>
      </div>

      {/* En pantallas angostas el resultado queda abajo: esta barra mantiene el precio a la vista. */}
      <a
        href="#resultado"
        className="sticky bottom-3 z-10 mt-4 flex items-center justify-between gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground shadow-lg xl:hidden"
      >
        <span className="text-sm">
          Sugerido{" "}
          <span className="text-base font-semibold tabular-nums">
            {formatPesos(quote.priceCents)}
          </span>
          <span className="text-primary-foreground/70">
            {" "}
            · ganancia {formatPesos(quote.profitCents)}
            {quote.profitPctOnCost !== null ? ` (${n(quote.profitPctOnCost)}%)` : ""}
          </span>
        </span>
        <span className="text-sm font-medium underline underline-offset-2">Ver desglose</span>
      </a>
    </>
  );
}
