"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { linkVersionToVariantAction } from "@/app/admin/lab/[id]/actions";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { NativeSelect } from "@/components/admin/ui/form-controls";

export type VersionRow = {
  id: string;
  version: number;
  changeSummary: string;
  createdAt: string;
  isManifold: boolean | null;
  templated: boolean;
  variants: { id: string; sku: string; productId: string | null; productName: string }[];
};

type Props = {
  modelId: string;
  currentId: string;
  versions: VersionRow[];
  /** Variantes que se pueden ligar (solo para roles de catálogo). */
  linkable: { id: string; label: string }[];
};

function LinkVariant({ modelId, versionId, linkable }: { modelId: string; versionId: string; linkable: Props["linkable"] }) {
  const [variantId, setVariantId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <NativeSelect value={variantId} onChange={(event) => setVariantId(event.target.value)} className="h-7 max-w-64 text-xs" aria-label="Variante a ligar">
        <option value="">Ligar a una variante…</option>
        {linkable.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </NativeSelect>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7"
        disabled={!variantId || pending}
        onClick={() =>
          startTransition(async () => {
            const result = await linkVersionToVariantAction({ modelId, versionId, variantId });
            setMessage(result.message);
          })
        }
      >
        Ligar variante
      </Button>
      {message ? <span className="w-full text-xs text-muted-foreground">{message}</span> : null}
    </div>
  );
}

export function VersionsPanel({ modelId, currentId, versions, linkable }: Props) {
  const [compare, setCompare] = useState<string[]>([]);
  const toggle = (id: string) => setCompare((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id].slice(-2)));

  return (
    <div className="space-y-3">
      <ul className="divide-y text-sm">
        {versions.map((version) => (
          <li key={version.id} className="py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/lab/${modelId}?v=${version.id}`} className={`font-medium ${version.id === currentId ? "" : "underline"}`}>
                v{version.version}
              </Link>
              {version.id === currentId ? <Badge variant="secondary">Viendo</Badge> : null}
              {version.isManifold === false ? <Badge variant="destructive">No manifold</Badge> : null}
              {!version.templated ? <Badge variant="outline">Sin plantillizar</Badge> : null}
              <span className="text-xs text-muted-foreground">
                {new Date(version.createdAt).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "medium" })}
              </span>
              <label className="ml-auto inline-flex items-center gap-1.5 text-xs">
                <input type="checkbox" className="size-4 accent-primary" checked={compare.includes(version.id)} onChange={() => toggle(version.id)} />
                Comparar
              </label>
            </div>
            <p className="text-muted-foreground">{version.changeSummary || "Versión inicial."}</p>
            {version.variants.length ? (
              <p className="mt-1 flex flex-wrap gap-2 text-xs">
                {version.variants.map((variant) =>
                  variant.productId ? (
                    <Link key={variant.id} href={`/admin/productos/${variant.productId}`} className="underline">
                      {variant.productName} · {variant.sku}
                    </Link>
                  ) : (
                    <span key={variant.id}>{variant.sku}</span>
                  ),
                )}
              </p>
            ) : null}
            {linkable.length ? <LinkVariant modelId={modelId} versionId={version.id} linkable={linkable} /> : null}
          </li>
        ))}
      </ul>
      {compare.length === 2 ? (
        <Button asChild size="sm">
          <Link href={`/admin/lab/${modelId}/comparar?a=${compare[0]}&b=${compare[1]}`}>Comparar versiones</Link>
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">Marca dos versiones para compararlas lado a lado.</p>
      )}
    </div>
  );
}
