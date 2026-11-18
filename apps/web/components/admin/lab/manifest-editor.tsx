"use client";

import { charsetNames, manifestSchema, operationNames, type Manifest } from "@impresiones/shared";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { saveManifestAction } from "@/app/admin/lab/[id]/actions";
import { Button } from "@/components/admin/ui/button";
import { FieldHint, Label, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

type Props = { modelId: string; versionId: string; initial: Manifest; detectedParts: string[] };

type Check = { manifest: Manifest; issues: null } | { manifest: null; issues: string[] };

function check(text: string): Check {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return { manifest: null, issues: [`El JSON no es válido: ${error instanceof Error ? error.message : "revisa comas y llaves"}.`] };
  }
  const parsed = manifestSchema.safeParse(json);
  if (parsed.success) return { manifest: parsed.data, issues: null };
  return { manifest: null, issues: parsed.error.issues.map((issue) => `${issue.path.join(".") || "manifiesto"}: ${issue.message}`) };
}

export function ManifestEditor({ modelId, versionId, initial, detectedParts }: Props) {
  const router = useRouter();
  const [text, setText] = useState(() => JSON.stringify(initial, null, 2));
  const [summary, setSummary] = useState("Plantillizado: partes y zonas de texto.");
  const [result, setResult] = useState<{ ok: boolean; message: string; errors?: string[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const status = useMemo(() => check(text), [text]);

  const edit = (change: (draft: Manifest) => void) => {
    if (!status.manifest) return;
    const next = structuredClone(status.manifest);
    change(next);
    setText(JSON.stringify(next, null, 2));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        <Label>
          Manifiesto (JSON)
          <Textarea value={text} onChange={(event) => setText(event.target.value)} rows={28} spellCheck={false} className="font-mono text-xs" />
        </Label>
        {status.issues ? (
          <ul className="list-disc space-y-0.5 rounded-md border border-destructive/40 bg-destructive/5 p-3 pl-7 text-sm text-destructive" role="alert">
            {status.issues.slice(0, 12).map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            Manifiesto válido: {status.manifest.parts.length} partes, {Object.keys(status.manifest.params).length} parámetros, {status.manifest.text_zones.length} zonas de texto.
          </p>
        )}
        <Label>
          Qué cambió
          <Input value={summary} maxLength={300} onChange={(event) => setSummary(event.target.value)} />
        </Label>
        <Button
          type="button"
          disabled={pending || !status.manifest}
          onClick={() =>
            startTransition(async () => {
              const response = await saveManifestAction({ modelId, versionId, manifest: status.manifest, changeSummary: summary });
              setResult(response);
              if (response.ok && response.id) router.push(`/admin/lab/${modelId}?v=${response.id}`);
            })
          }
        >
          {pending ? "Guardando…" : "Guardar como versión"}
        </Button>
        {result && !result.ok ? (
          <div className="text-sm text-destructive" role="alert">
            <p>{result.message}</p>
            {result.errors?.length ? (
              <ul className="list-disc pl-5">
                {result.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      <aside className="space-y-4 text-sm">
        <section className="space-y-2">
          <h3 className="font-medium">Atajos</h3>
          <FieldHint>Modifican el JSON de la izquierda; solo funcionan si es válido.</FieldHint>
          {detectedParts.length ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!status.manifest}
              onClick={() =>
                edit((draft) => {
                  draft.parts = detectedParts.map((id) => draft.parts.find((part) => part.id === id) ?? { id, label: id.replace(/_/g, " ") });
                })
              }
            >
              Usar las {detectedParts.length} partes detectadas
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!status.manifest}
            onClick={() =>
              edit((draft) => {
                const id = `parte_${draft.parts.length + 1}`;
                draft.parts.push({ id, label: `Parte ${draft.parts.length + 1}` });
              })
            }
          >
            Agregar parte
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!status.manifest || !status.manifest.parts.length}
            onClick={() =>
              edit((draft) => {
                const part = draft.parts[draft.parts.length - 1]!;
                const id = `texto_${draft.text_zones.length + 1}`;
                if (draft.kind === "parametric") {
                  draft.params[id] = { type: "string", label: "Texto", min_len: 1, max_len: 12, default: "Nombre", charset: "letters_es_spaces", customer_editable: true };
                  draft.text_zones.push({ id, part: part.id, param: id, min_letter_height_mm: 6 });
                } else {
                  draft.text_zones.push({ id, part: part.id, min_letter_height_mm: 6 });
                }
              })
            }
          >
            Agregar zona de texto
          </Button>
        </section>
        <section className="space-y-1">
          <h3 className="font-medium">Referencia</h3>
          <p className="text-muted-foreground">
            <code>parts[].id</code>: minúsculas, números y guion bajo; debe coincidir con el nombre del objeto en el 3MF.
          </p>
          <p className="text-muted-foreground">
            <code>default_filament</code>: «material-color», por ejemplo <code>pla-rojo</code>.
          </p>
          <p className="text-muted-foreground">Juegos de caracteres: {charsetNames.join(", ")}.</p>
          <p className="text-muted-foreground">Operaciones: {operationNames.join(", ")}.</p>
          <p className="text-muted-foreground">
            <code>customer_editable: true</code> deja que el cliente cambie ese parámetro en la tienda, dentro de los límites.
          </p>
        </section>
      </aside>
    </div>
  );
}
