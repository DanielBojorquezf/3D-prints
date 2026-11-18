"use client";

import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState, useTransition } from "react";

import { reorderFeatured } from "@/app/admin/productos/actions";
import { Button } from "@/components/admin/ui/button";

type FeaturedItem = { id: string; name: string; image: string | null };

export function FeaturedOrder({ items: initial }: { items: FeaturedItem[] }) {
  const [items, setItems] = useState(initial);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const changed = items.some((item, index) => item.id !== initial[index]?.id);

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length || from === to) return;
    setItems((current) => {
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    setMessage("");
  }

  function save() {
    startTransition(async () => {
      const result = await reorderFeatured(items.map((item) => item.id));
      setMessage(result.message);
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Aún no hay productos destacados. Activa «Destacado» en la lista.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {items.map((item, index) => (
          <li
            key={item.id}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              setDragIndex(index);
            }}
            onDragOver={(event) => {
              if (dragIndex === null) return;
              event.preventDefault();
              if (dragIndex !== index) {
                move(dragIndex, index);
                setDragIndex(index);
              }
            }}
            onDrop={(event) => event.preventDefault()}
            onDragEnd={() => setDragIndex(null)}
            className={`flex cursor-grab items-center gap-3 rounded-lg border bg-card p-2 ${dragIndex === index ? "opacity-50" : ""}`}
          >
            <GripVertical className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="w-6 text-sm tabular-nums text-muted-foreground">{index + 1}</span>
            {item.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- miniaturas de 40 px de orígenes variados
              <img src={item.image} alt="" className="size-10 rounded-md border object-cover" />
            ) : (
              <div className="size-10 rounded-md border bg-muted" />
            )}
            <span className="flex-1 font-medium">{item.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Subir ${item.name}`}
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Bajar ${item.name}`}
              disabled={index === items.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown />
            </Button>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-3">
        <Button type="button" onClick={save} disabled={pending || !changed}>
          {pending ? "Guardando orden…" : "Guardar orden"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      </div>
    </div>
  );
}
