"use client";

import { useState, useTransition } from "react";

import { acceptDraftAction, discardDraftAction, saveDraftAsVariantAction, type ActionResult } from "@/app/admin/lab/[id]/actions";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Label, NativeSelect } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

export type DraftItem = {
  id: string;
  status: "pending" | "ready" | "failed" | "accepted" | "discarded";
  steps: string[];
  warnings: string[];
  error: string | null;
  createdAt: string;
  hasPreview: boolean;
  renderUrl: string | null;
};

type Props = {
  drafts: DraftItem[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  products: { id: string; name: string }[];
  canCreateVariant: boolean;
};

const statusLabel: Record<DraftItem["status"], string> = {
  pending: "Procesando",
  ready: "Listo",
  failed: "Falló",
  accepted: "Guardado",
  discarded: "Descartado",
};

function DraftCard({ draft, selected, onSelect, products, canCreateVariant }: { draft: DraftItem; selected: boolean } & Omit<Props, "drafts" | "selectedId">) {
  const [mode, setMode] = useState<"idle" | "version" | "variant">("idle");
  const [summary, setSummary] = useState(draft.steps.join("; ").slice(0, 300));
  const [variant, setVariant] = useState({ productId: products[0]?.id ?? "", sku: "", name: "", price: "" });
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const response = await action();
      setResult(response);
      if (response.ok) setMode("idle");
    });

  return (
    <li className={`rounded-lg border p-3 text-sm ${selected ? "border-primary ring-2 ring-primary/30" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={draft.status === "ready" ? "success" : draft.status === "failed" ? "destructive" : "warning"}>{statusLabel[draft.status]}</Badge>
        <span className="text-xs text-muted-foreground">
          {new Date(draft.createdAt).toLocaleString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "short", timeStyle: "short" })}
        </span>
        {draft.hasPreview ? (
          <Button type="button" size="sm" variant={selected ? "default" : "outline"} className="ml-auto h-7" onClick={() => onSelect(selected ? null : draft.id)}>
            {selected ? "Viendo borrador" : "Ver en el visor"}
          </Button>
        ) : null}
      </div>
      <ul className="mt-2 list-disc pl-5">
        {draft.steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ul>
      {draft.renderUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={draft.renderUrl} alt="Render del borrador" className="mt-2 aspect-square w-32 rounded border bg-[#EEF1F4] object-contain" />
      ) : null}
      {draft.warnings.length ? <p className="mt-2 text-xs text-amber-800">{draft.warnings.join(" ")}</p> : null}
      {draft.error ? <p className="mt-2 text-xs text-destructive">{draft.error}</p> : null}

      {mode === "version" ? (
        <div className="mt-3 space-y-2">
          <Label>
            Qué cambió
            <Input value={summary} maxLength={300} onChange={(event) => setSummary(event.target.value)} />
          </Label>
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={pending} onClick={() => run(() => acceptDraftAction({ draftId: draft.id, changeSummary: summary }))}>
              Guardar versión
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setMode("idle")}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "variant" ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Label className="sm:col-span-2">
            Qué cambió
            <Input value={summary} maxLength={300} onChange={(event) => setSummary(event.target.value)} />
          </Label>
          <Label className="sm:col-span-2">
            Producto
            <NativeSelect value={variant.productId} onChange={(event) => setVariant({ ...variant, productId: event.target.value })}>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </NativeSelect>
          </Label>
          <Label>
            Nombre de la variante
            <Input value={variant.name} maxLength={80} onChange={(event) => setVariant({ ...variant, name: event.target.value })} placeholder="Rojo, 8 cm" />
          </Label>
          <Label>
            SKU
            <Input value={variant.sku} maxLength={40} onChange={(event) => setVariant({ ...variant, sku: event.target.value })} placeholder="ADO-NOM-ROJO" />
          </Label>
          <Label>
            Precio (pesos)
            <Input value={variant.price} inputMode="decimal" onChange={(event) => setVariant({ ...variant, price: event.target.value })} placeholder="189" />
          </Label>
          <div className="flex items-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={pending || !variant.productId}
              onClick={() => run(() => saveDraftAsVariantAction({ draftId: draft.id, changeSummary: summary, ...variant }))}
            >
              Guardar variante
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setMode("idle")}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "idle" && (draft.status === "ready" || draft.status === "pending" || draft.status === "failed") ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {draft.status === "ready" ? (
            <>
              <Button type="button" size="sm" onClick={() => setMode("version")}>
                Guardar como versión
              </Button>
              {canCreateVariant && products.length ? (
                <Button type="button" size="sm" variant="outline" onClick={() => setMode("variant")}>
                  Guardar como variante de producto
                </Button>
              ) : null}
            </>
          ) : null}
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(() => discardDraftAction({ draftId: draft.id }))}>
            Descartar
          </Button>
        </div>
      ) : null}
      {result ? (
        <p className={`mt-2 text-xs ${result.ok ? "text-muted-foreground" : "text-destructive"}`} role="status">
          {result.message}
        </p>
      ) : null}
    </li>
  );
}

export function DraftsPanel({ drafts, ...rest }: Props) {
  if (!drafts.length) {
    return <p className="text-sm text-muted-foreground">No hay borradores. Crea uno con el formulario o pídeselo al asistente.</p>;
  }
  return (
    <ul className="space-y-2">
      {drafts.map((draft) => (
        <DraftCard key={draft.id} draft={draft} selected={rest.selectedId === draft.id} {...rest} />
      ))}
    </ul>
  );
}
