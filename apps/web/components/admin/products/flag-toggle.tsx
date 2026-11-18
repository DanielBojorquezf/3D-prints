"use client";

import { useOptimistic, useState, useTransition } from "react";

import { setProductFlag } from "@/app/admin/productos/actions";

export function FlagToggle({
  productId,
  field,
  value,
  label,
}: {
  productId: string;
  field: "is_visible_in_store" | "is_featured";
  value: boolean;
  label: string;
}) {
  const [optimistic, setOptimistic] = useOptimistic(value);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-1">
      <label className="inline-flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={optimistic}
          disabled={pending}
          aria-label={label}
          onChange={(event) => {
            const next = event.target.checked;
            setError("");
            startTransition(async () => {
              setOptimistic(next);
              const result = await setProductFlag({ id: productId, field, value: next });
              if (!result.ok) setError(result.message);
            });
          }}
        />
      </label>
      {error ? <p className="max-w-56 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
