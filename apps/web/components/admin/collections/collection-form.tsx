"use client";

import { useActionState } from "react";

import { saveCollection, type CollectionState } from "@/app/admin/colecciones/actions";
import { Button } from "@/components/admin/ui/button";
import { Checkbox, FieldHint, Label, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

const initial: CollectionState = { ok: false, message: "" };

export type CollectionValues = {
  id: string;
  name: string;
  slug: string;
  description: string;
  startsAt: string;
  endsAt: string;
  priority: number;
  isVisible: boolean;
  heroImage: string;
};

export function CollectionForm({ values }: { values: CollectionValues }) {
  const [state, action, pending] = useActionState(saveCollection, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={values.id} />
      <Label>
        Nombre
        <Input name="name" defaultValue={values.name} required />
      </Label>
      <Label>
        Slug
        <Input name="slug" defaultValue={values.slug} required placeholder="dia-de-muertos" />
      </Label>
      <Label>
        Descripción
        <Textarea name="description" rows={2} defaultValue={values.description} />
      </Label>
      <div className="grid grid-cols-2 gap-3">
        <Label>
          Empieza
          <Input name="startsAt" type="date" defaultValue={values.startsAt} />
        </Label>
        <Label>
          Termina
          <Input name="endsAt" type="date" defaultValue={values.endsAt} />
        </Label>
      </div>
      <Label>
        Prioridad (0 a 100)
        <Input name="priority" type="number" min={0} max={100} defaultValue={values.priority} />
      </Label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Imagen de portada</legend>
        {values.heroImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa en el admin
          <img src={values.heroImage} alt="" className="aspect-[8/3] w-full rounded-md border object-cover" />
        ) : null}
        <Input name="heroImage" type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Imagen de portada" />
        <FieldHint>Se ve en la página de la temporada y en la banda de temporada del inicio. Horizontal, 1600 × 600 px, hasta 5 MB.</FieldHint>
        {values.heroImage ? <Checkbox name="removeHeroImage" label="Quitar la imagen de portada" /> : null}
      </fieldset>
      <Checkbox name="isVisible" defaultChecked={values.isVisible} label="Visible en la tienda" />
      <Button type="submit" disabled={pending} className="w-fit">
        {values.id ? "Guardar temporada" : "Crear temporada"}
      </Button>
      <p role="status" className={`text-sm ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
        {state.message}
      </p>
    </form>
  );
}
