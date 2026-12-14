"use client";

import { blogSlugFromTitle } from "@impresiones/shared";
import Link from "next/link";
import { useActionState, useState } from "react";

import { savePost, type BlogState } from "@/app/admin/blog/actions";
import { Button } from "@/components/admin/ui/button";
import {
  Checkbox,
  FieldHint,
  Label,
  NativeSelect,
  Textarea,
} from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

const initial: BlogState = { ok: false, message: "" };

export type PostCategory = { id: string; name: string; archived: boolean };

export type PostValues = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  categoryId: string;
  status: "draft" | "published";
  archived: boolean;
  coverUrl: string;
  categories: PostCategory[];
};

export function PostForm({ values }: { values: PostValues }) {
  const [state, action, pending] = useActionState(savePost, initial);
  const [title, setTitle] = useState(values.title);
  const [slug, setSlug] = useState(values.slug);
  const [slugEdited, setSlugEdited] = useState(values.slug.length > 0);
  const choices = values.categories.filter(
    (category) => !category.archived || category.id === values.categoryId,
  );

  if (choices.length === 0) {
    return (
      <p className="text-sm">
        Crea una sección en el{" "}
        <Link href="/admin/blog" className="underline">
          blog
        </Link>{" "}
        antes de escribir una nota.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={values.id} />
      <Label>
        Título
        <Input
          name="title"
          value={title}
          required
          onChange={(event) => {
            const next = event.target.value;
            setTitle(next);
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
          placeholder="como-elegir-pla"
          onChange={(event) => {
            setSlugEdited(true);
            setSlug(event.target.value);
          }}
        />
        <FieldHint>Minúsculas y guiones. La nota queda en /blog/{slug || "slug"}.</FieldHint>
      </Label>
      <Label>
        Sección
        <NativeSelect name="categoryId" defaultValue={values.categoryId || choices[0]?.id} required>
          {choices.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
              {category.archived ? " (archivada)" : ""}
            </option>
          ))}
        </NativeSelect>
      </Label>
      <Label>
        Resumen
        <Textarea name="excerpt" rows={2} defaultValue={values.excerpt} />
        <FieldHint>
          Sale en la lista del blog y al compartir la nota. Hasta 300 caracteres.
        </FieldHint>
      </Label>
      <Label>
        Texto
        <Textarea name="body" rows={14} defaultValue={values.body} />
        <FieldHint>
          Separa párrafos con una línea en blanco. «## » abre un subtítulo y «- » una viñeta.
        </FieldHint>
      </Label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Portada</legend>
        {values.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa en el admin
          <img
            src={values.coverUrl}
            alt=""
            className="aspect-[16/10] w-full rounded-md border object-cover"
          />
        ) : null}
        <Input
          name="cover"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          aria-label="Portada"
        />
        <FieldHint>
          JPG, PNG, WEBP o AVIF, hasta 5 MB. Si no subes foto, la nota se publica igual.
        </FieldHint>
        {values.coverUrl ? <Checkbox name="removeCover" label="Quitar la portada" /> : null}
      </fieldset>
      <Label>
        Estado
        <NativeSelect name="status" defaultValue={values.status}>
          <option value="draft">Borrador</option>
          <option value="published">Publicada</option>
        </NativeSelect>
        <FieldHint>Publicada se ve en la tienda si la sección también está visible.</FieldHint>
      </Label>
      {values.id ? (
        <>
          <Checkbox name="archive" defaultChecked={values.archived} label="Archivar esta nota" />
          <FieldHint>La nota deja de verse en la tienda. Puedes restaurarla después.</FieldHint>
        </>
      ) : null}
      <Button type="submit" disabled={pending} className="w-fit">
        {values.id ? "Guardar nota" : "Crear nota"}
      </Button>
      <p role="status" className={`text-sm ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
        {state.message}
      </p>
    </form>
  );
}
