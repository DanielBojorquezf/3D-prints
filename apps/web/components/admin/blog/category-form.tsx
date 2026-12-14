"use client";

import { blogSlugFromTitle } from "@impresiones/shared";
import { useActionState, useState } from "react";

import { saveCategory, type BlogState } from "@/app/admin/blog/actions";
import { Button } from "@/components/admin/ui/button";
import { Checkbox, FieldHint, Label, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

const initial: BlogState = { ok: false, message: "" };

export type CategoryValues = {
  id: string;
  name: string;
  slug: string;
  description: string;
  sort: number;
  isVisible: boolean;
  archived: boolean;
};

export function CategoryForm({ values }: { values: CategoryValues }) {
  const [state, action, pending] = useActionState(saveCategory, initial);
  const [name, setName] = useState(values.name);
  const [slug, setSlug] = useState(values.slug);
  const [slugEdited, setSlugEdited] = useState(values.slug.length > 0);

  return (
    <form action={action} className="mt-4 flex flex-col gap-3">
      <input type="hidden" name="id" value={values.id} />
      <Label>
        Nombre
        <Input
          name="name"
          value={name}
          required
          onChange={(event) => {
            const next = event.target.value;
            setName(next);
            if (!slugEdited) setSlug(blogSlugFromTitle(next));
          }}
        />
      </Label>
      <Label>
        Slug
        <Input
          name="slug"
          value={slug}
          required
          placeholder="datos"
          onChange={(event) => {
            setSlugEdited(true);
            setSlug(event.target.value);
          }}
        />
        <FieldHint>Minúsculas y guiones. Ejemplo: dia-de-muertos.</FieldHint>
      </Label>
      <Label>
        Descripción
        <Textarea name="description" rows={2} defaultValue={values.description} />
      </Label>
      <Label>
        Orden (0 a 100)
        <Input name="sort" type="number" min={0} max={100} defaultValue={values.sort} />
        <FieldHint>La sección con el número más alto aparece primero.</FieldHint>
      </Label>
      <Checkbox name="isVisible" defaultChecked={values.isVisible} label="Visible en la tienda" />
      <Checkbox name="archive" defaultChecked={values.archived} label="Archivar sección" />
      <FieldHint>Archivar oculta la sección y sus notas. Las notas siguen en el panel.</FieldHint>
      <Button type="submit" disabled={pending} className="w-fit">
        {values.id ? "Guardar sección" : "Crear sección"}
      </Button>
      <p role="status" className={`text-sm ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
        {state.message}
      </p>
    </form>
  );
}
