"use client";

import { useState, useTransition } from "react";

import { generateProductCopyAction } from "@/app/admin/productos/ai-actions";
import { Button } from "@/components/admin/ui/button";
import { FieldHint } from "@/components/admin/ui/form-controls";

type Source = {
  name: string;
  categoryId?: string | null;
  materials?: string | null;
  care?: string | null;
  leadTimeDays?: number | null;
  variants: { name: string; customizable?: boolean }[];
};

type Copy = { descriptionMd: string; seoTitle: string; seoDescription: string };

/** Llena descripción y SEO con un borrador de la IA. Todo queda editable y nada se guarda solo. */
export function GenerateCopyButton({ values, categories, onDraft }: { values: Source; categories: { id: string; name: string }[]; onDraft: (copy: Copy) => void }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await generateProductCopyAction({
              name: values.name,
              category: categories.find((category) => category.id === values.categoryId)?.name ?? "",
              materials: values.materials ?? "",
              care: values.care ?? "",
              leadTimeDays: values.leadTimeDays ?? null,
              variants: values.variants.map((variant) => variant.name).filter(Boolean),
              customizable: values.variants.some((variant) => variant.customizable),
            });
            if (!result.ok) {
              setMessage({ ok: false, text: result.message });
              return;
            }
            onDraft({ descriptionMd: result.description, seoTitle: result.seoTitle, seoDescription: result.seoDescription });
            setMessage({ ok: true, text: "Borrador generado en descripción y SEO. Revísalo antes de guardar." });
          })
        }
      >
        {pending ? "Generando…" : "Generar descripción"}
      </Button>
      {message ? <FieldHint className={message.ok ? undefined : "text-destructive"}>{message.text}</FieldHint> : null}
    </div>
  );
}
