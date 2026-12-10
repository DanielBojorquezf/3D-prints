import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Campo numérico con unidad a la vista ($ antes, g / min / % después).
 * Guarda texto: así se puede borrar el campo o escribir «0.» sin que el valor salte.
 */
function NumberField({
  label,
  hint,
  prefix,
  suffix,
  value,
  onValueChange,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "prefix" | "type"> & {
  label: React.ReactNode;
  hint?: React.ReactNode;
  prefix?: string;
  suffix?: string;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-sm font-medium", className)}>
      <span className="truncate">{label}</span>
      <span className="flex h-8 items-center rounded-lg border border-input bg-card transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15">
        {prefix ? (
          <span className="pl-2.5 font-normal text-muted-foreground select-none">{prefix}</span>
        ) : null}
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) =>
            onValueChange(event.target.value.replace(/[^0-9.,]/g, "").replace(",", "."))
          }
          className={cn(
            "h-full w-full min-w-0 bg-transparent font-normal tabular-nums outline-none placeholder:text-muted-foreground",
            prefix ? "pl-1" : "pl-2.5",
            suffix ? "pr-1" : "pr-2.5",
          )}
          {...props}
        />
        {suffix ? (
          <span className="shrink-0 pr-2.5 text-xs font-normal text-muted-foreground select-none">
            {suffix}
          </span>
        ) : null}
      </span>
      {hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

/** Convierte lo escrito en número; vacío o inválido vale 0. */
function toNumber(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Pesos escritos a centavos enteros. */
function toCents(value: string): number {
  return Math.round(toNumber(value) * 100);
}

/** Centavos a texto editable: «12.5» → «12.50», «40000» → «400». */
function centsToText(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export { NumberField, centsToText, toCents, toNumber };
