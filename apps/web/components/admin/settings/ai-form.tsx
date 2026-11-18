"use client";

import { aiProviderEnv, aiProviderLabels, aiProviders, type AiProvider, type AiSettings } from "@impresiones/shared";
import { useState, useTransition } from "react";

import { saveAiSettingsAction, type SettingsResult } from "@/app/admin/configuracion/actions";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, Checkbox, FieldHint, Label, NativeSelect } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

type Props = { initial: AiSettings; keys: Record<AiProvider, boolean>; spentUsd: number };

export function AiSettingsForm({ initial, keys, spentUsd }: Props) {
  const [values, setValues] = useState(initial);
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [pending, startTransition] = useTransition();
  const setProvider = (provider: AiProvider, patch: Partial<AiSettings["providers"][AiProvider]>) =>
    setValues((current) => ({ ...current, providers: { ...current.providers, [provider]: { ...current.providers[provider], ...patch } } }));
  const pct = values.monthly_limit_usd > 0 ? Math.min(100, (spentUsd / values.monthly_limit_usd) * 100) : 0;

  return (
    <form
      className="flex max-w-4xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => setResult(await saveAiSettingsAction(values)));
      }}
    >
      <Card>
        <CardTitle className="mb-3">Proveedor activo</CardTitle>
        <Label className="max-w-sm">
          Proveedor del asistente
          <NativeSelect value={values.provider} onChange={(event) => setValues({ ...values, provider: event.target.value as AiProvider })}>
            {aiProviders.map((provider) => (
              <option key={provider} value={provider}>
                {aiProviderLabels[provider]}
                {keys[provider] ? "" : " (sin llave)"}
              </option>
            ))}
          </NativeSelect>
          <FieldHint>Antes de cambiarlo, corre «pnpm ai:evals» para comparar precisión y costo con los 20 casos de prueba.</FieldHint>
        </Label>
        {!keys[values.provider] ? (
          <p className="mt-3 text-sm text-destructive">
            Falta {aiProviderEnv[values.provider]} en el entorno del servidor. Agrégala a apps/web/.env.local o a las variables de Vercel y reinicia.
          </p>
        ) : null}
      </Card>

      <Card>
        <CardTitle className="mb-3">Modelos y precios</CardTitle>
        <div className="space-y-4">
          {aiProviders.map((provider) => (
            <fieldset key={provider} className="grid gap-3 sm:grid-cols-[160px_1fr_140px_140px] sm:items-end">
              <legend className="sr-only">{aiProviderLabels[provider]}</legend>
              <div className="flex items-center gap-2 text-sm font-medium">
                {aiProviderLabels[provider]}
                <Badge variant={keys[provider] ? "success" : "outline"}>{keys[provider] ? "Llave lista" : "Sin llave"}</Badge>
              </div>
              <Label>
                Modelo
                <Input value={values.providers[provider].model} maxLength={80} onChange={(event) => setProvider(provider, { model: event.target.value })} />
              </Label>
              <Label>
                US$ por millón de tokens de entrada
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={values.providers[provider].input_usd_per_mtok}
                  onChange={(event) => setProvider(provider, { input_usd_per_mtok: Number(event.target.value) || 0 })}
                />
              </Label>
              <Label>
                US$ por millón de tokens de salida
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={values.providers[provider].output_usd_per_mtok}
                  onChange={(event) => setProvider(provider, { output_usd_per_mtok: Number(event.target.value) || 0 })}
                />
              </Label>
            </fieldset>
          ))}
        </div>
        <FieldHint className="mt-3 block">Los precios sirven para registrar el costo de cada mensaje; cópialos de la página de precios del proveedor.</FieldHint>
      </Card>

      <Card>
        <CardTitle className="mb-3">Gasto y límites</CardTitle>
        <p className="mb-3 text-sm">
          Este mes: <span className="font-medium tabular-nums">US${spentUsd.toFixed(2)}</span> de US${values.monthly_limit_usd.toFixed(2)}
        </p>
        <div className="mb-4 h-2 w-full max-w-md overflow-hidden rounded bg-muted" aria-hidden>
          <div className={`h-full ${pct >= values.warn_at_pct ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Label>
            Límite mensual (US$)
            <Input type="number" min={0} step={1} value={values.monthly_limit_usd} onChange={(event) => setValues({ ...values, monthly_limit_usd: Number(event.target.value) || 0 })} />
            <FieldHint>Al llegar al límite, el asistente se detiene hasta el mes siguiente.</FieldHint>
          </Label>
          <Label>
            Avisar al llegar a (%)
            <Input type="number" min={1} max={100} step={1} value={values.warn_at_pct} onChange={(event) => setValues({ ...values, warn_at_pct: Number(event.target.value) || 80 })} />
          </Label>
          <Label>
            Pasos máximos por mensaje
            <Input type="number" min={1} max={20} step={1} value={values.max_steps} onChange={(event) => setValues({ ...values, max_steps: Number(event.target.value) || 6 })} />
            <FieldHint>Cuántas herramientas puede encadenar el asistente en una respuesta.</FieldHint>
          </Label>
        </div>
        <Checkbox
          className="mt-4"
          label="Permitir cambios de forma con código (generate_code)"
          checked={false}
          disabled
          onChange={() => undefined}
        />
        <FieldHint className="mt-1 block">Desactivado en v1: requiere el sandbox sin red del worker. Se habilitará en una versión posterior.</FieldHint>
      </Card>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar configuración"}
        </Button>
        {result ? (
          <p className={`text-sm ${result.ok ? "text-muted-foreground" : "text-destructive"}`} role="status">
            {result.message} {result.errors?.join(" ")}
          </p>
        ) : null}
      </div>
    </form>
  );
}
