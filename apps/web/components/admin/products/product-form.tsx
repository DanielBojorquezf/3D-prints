"use client";

import { fulfillmentLabels, statusLabels, type ProductInput } from "@impresiones/shared";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";

import { saveProduct, uploadProductImage, type ProductFormState } from "@/app/admin/productos/actions";
import { GenerateCopyButton } from "@/components/admin/products/generate-copy-button";
import { GenerateStudioForm } from "@/components/admin/products/generate-studio-form";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, Checkbox, FieldHint, Label, NativeSelect, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

export type ProductFormValues = Omit<ProductInput, "variants"> & {
  variants: (Omit<ProductInput["variants"][number], "price"> & { price: string; linkedModel?: string | null })[];
};

type Option = { id: string; name: string };

const initial: ProductFormState = { ok: false, message: "" };

function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ProductForm({
  productId,
  initialValues,
  categories,
  collections,
  imageBaseUrl,
  publishBlock,
  studioBlocked,
  saved,
}: {
  productId?: string;
  initialValues: ProductFormValues;
  categories: Option[];
  collections: Option[];
  imageBaseUrl: string;
  publishBlock: string | null;
  studioBlocked: string | null;
  saved: boolean;
}) {
  const [values, setValues] = useState(initialValues);
  const [slugTouched, setSlugTouched] = useState(Boolean(productId));
  const [state, action, pending] = useActionState(saveProduct, saved ? { ok: true, message: "Producto creado." } : initial);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploading, startUpload] = useTransition();
  const errors = state.fieldErrors ?? {};

  function set<K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function setVariant(index: number, patch: Partial<ProductFormValues["variants"][number]>) {
    set(
      "variants",
      values.variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)),
    );
  }

  function moveImage(index: number, delta: number) {
    const next = [...values.images];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    set("images", next);
  }

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const previewUrl = (path: string) =>
    path.startsWith("http") || path.startsWith("/") ? path : `${imageBaseUrl}/storage/v1/object/public/store-media/${path}`;

  return (
    <form action={action} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <input type="hidden" name="id" value={productId ?? ""} />
      <input type="hidden" name="payload" value={JSON.stringify(values)} />

      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <CardTitle>Datos del producto</CardTitle>
          <Label>
            Nombre
            <Input
              value={values.name}
              aria-invalid={errors.name ? true : undefined}
              onChange={(event) => {
                const name = event.target.value;
                setValues((current) => ({ ...current, name, slug: slugTouched ? current.slug : slugify(name) }));
              }}
            />
            {errors.name ? <FieldHint className="text-destructive">{errors.name}</FieldHint> : null}
          </Label>
          <Label>
            Slug
            <Input
              value={values.slug}
              aria-invalid={errors.slug ? true : undefined}
              onChange={(event) => {
                setSlugTouched(true);
                set("slug", event.target.value);
              }}
            />
            <FieldHint className={errors.slug ? "text-destructive" : undefined}>
              {errors.slug ?? `La dirección queda en /p/${values.slug || "slug"}.`}
            </FieldHint>
          </Label>
          <Label>
            Descripción
            <Textarea rows={4} value={values.descriptionMd} onChange={(event) => set("descriptionMd", event.target.value)} />
          </Label>
          <GenerateCopyButton values={values} categories={categories} onDraft={(copy) => setValues((current) => ({ ...current, ...copy }))} />
          <div className="grid gap-4 md:grid-cols-2">
            <Label>
              Material
              <Input value={values.materials} onChange={(event) => set("materials", event.target.value)} />
            </Label>
            <Label>
              Cuidados
              <Input value={values.care} onChange={(event) => set("care", event.target.value)} />
            </Label>
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <CardTitle>Variantes y precios</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                set("variants", [
                  ...values.variants,
                  { sku: "", name: "", price: "", customizable: false, isActive: true },
                ])
              }
            >
              <Plus /> Agregar variante
            </Button>
          </div>
          {errors.variants ? <p className="text-sm text-destructive">{errors.variants}</p> : null}
          <div className="flex flex-col gap-3">
            {values.variants.map((variant, index) => (
              <div key={variant.id ?? `nueva-${index}`} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_1.2fr_110px_auto]">
                <Label>
                  SKU
                  <Input
                    value={variant.sku}
                    aria-invalid={errors[`variants.${index}.sku`] ? true : undefined}
                    onChange={(event) => setVariant(index, { sku: event.target.value.toUpperCase() })}
                  />
                </Label>
                <Label>
                  Nombre
                  <Input value={variant.name} onChange={(event) => setVariant(index, { name: event.target.value })} />
                </Label>
                <Label>
                  Precio (MXN)
                  <Input
                    inputMode="decimal"
                    value={variant.price}
                    aria-invalid={errors[`variants.${index}.price`] ? true : undefined}
                    onChange={(event) => setVariant(index, { price: event.target.value })}
                  />
                </Label>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar variante ${variant.name || index + 1}`}
                    disabled={values.variants.length === 1}
                    onClick={() => set("variants", values.variants.filter((_, i) => i !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-4 md:col-span-4">
                  <Checkbox
                    label="Se personaliza con texto"
                    checked={variant.customizable}
                    onChange={(event) => setVariant(index, { customizable: event.target.checked })}
                  />
                  <Checkbox
                    label="Activa"
                    checked={variant.isActive}
                    onChange={(event) => setVariant(index, { isActive: event.target.checked })}
                  />
                  {variant.linkedModel ? (
                    <span className="text-xs text-muted-foreground">Modelo: {variant.linkedModel}</span>
                  ) : null}
                </div>
                {[`variants.${index}.sku`, `variants.${index}.name`, `variants.${index}.price`].map((key) =>
                  errors[key] ? (
                    <p key={key} className="text-xs text-destructive md:col-span-4">
                      {errors[key]}
                    </p>
                  ) : null,
                )}
              </div>
            ))}
          </div>
          <FieldHint>Quitar una variante la desactiva; no se borra porque puede estar en pedidos.</FieldHint>
        </Card>

        <Card className="flex flex-col gap-3">
          <CardTitle>Fotos</CardTitle>
          <FieldHint>Arrastra las fotos o usa las flechas para cambiar el orden. La primera es la portada.</FieldHint>
          <ul className="flex flex-col gap-3">
            {values.images.map((image, index) => (
              <li
                key={image.path}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  setDragIndex(index);
                }}
                onDragOver={(event) => {
                  if (dragIndex === null) return;
                  event.preventDefault();
                  if (dragIndex !== index) {
                    moveImage(dragIndex, index - dragIndex);
                    setDragIndex(index);
                  }
                }}
                onDrop={(event) => event.preventDefault()}
                onDragEnd={() => setDragIndex(null)}
                className={`flex cursor-grab items-start gap-3 rounded-lg border p-3 ${dragIndex === index ? "opacity-50" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- vista previa en el admin */}
                <img src={previewUrl(image.path)} alt="" className="size-20 shrink-0 rounded-md border object-cover" />
                <Label className="flex-1">
                  Texto alternativo
                  <Input
                    value={image.alt}
                    aria-invalid={errors[`images.${index}.alt`] ? true : undefined}
                    placeholder="Llavero azul con el nombre Sofía"
                    onChange={(event) =>
                      set(
                        "images",
                        values.images.map((item, i) => (i === index ? { ...item, alt: event.target.value } : item)),
                      )
                    }
                  />
                  {errors[`images.${index}.alt`] ? (
                    <FieldHint className="text-destructive">{errors[`images.${index}.alt`]}</FieldHint>
                  ) : null}
                </Label>
                <div className="flex flex-col gap-1">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Subir foto" disabled={index === 0} onClick={() => moveImage(index, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Bajar foto"
                    disabled={index === values.images.length - 1}
                    onClick={() => moveImage(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Quitar foto"
                    onClick={() => set("images", values.images.filter((_, i) => i !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Label>
            Agregar foto
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={uploading}
              className="text-sm"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setUploadMessage("Subiendo foto.");
                startUpload(async () => {
                  const data = new FormData();
                  data.set("file", file);
                  const result = await uploadProductImage(data);
                  setUploadMessage(result.message);
                  if (result.ok && result.path) {
                    const path = result.path;
                    setValues((current) => ({ ...current, images: [...current.images, { path, alt: "" }] }));
                  }
                });
              }}
            />
            <FieldHint>JPG, PNG, WEBP o AVIF de hasta 5 MB. La primera foto es la portada.</FieldHint>
          </Label>
          {uploadMessage ? <p role="status" className="text-sm">{uploadMessage}</p> : null}
          <GenerateStudioForm
            productId={productId}
            blocked={studioBlocked}
            onPhoto={(photo) => setValues((current) => ({ ...current, images: [...current.images, photo] }))}
          />
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <CardTitle>Publicación</CardTitle>
          {publishBlock ? (
            <p className="rounded-md bg-[#F8E1E1] p-3 text-sm text-[#8A2323]">{publishBlock}</p>
          ) : null}
          <Label>
            Estado
            <NativeSelect value={values.status} onChange={(event) => set("status", event.target.value as ProductFormValues["status"])}>
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Label>
          <Checkbox
            label="Mostrar en la tienda"
            checked={values.isVisibleInStore}
            onChange={(event) => set("isVisibleInStore", event.target.checked)}
          />
          <Checkbox label="Destacado en la portada" checked={values.isFeatured} onChange={(event) => set("isFeatured", event.target.checked)} />
          <Label>
            Orden entre destacados
            <Input
              type="number"
              min={0}
              value={values.featuredSort}
              onChange={(event) => set("featuredSort", Number(event.target.value))}
            />
          </Label>
          <Button type="submit" disabled={pending || uploading}>
            {pending ? "Guardando producto" : "Guardar producto"}
          </Button>
          <p role="status" className={`text-sm ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
            {state.message}
          </p>
        </Card>

        <Card className="flex flex-col gap-4">
          <CardTitle>Organización</CardTitle>
          <Label>
            Categoría
            <NativeSelect value={values.categoryId ?? ""} onChange={(event) => set("categoryId", event.target.value || null)}>
              <option value="">Sin categoría</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </NativeSelect>
          </Label>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Temporadas</legend>
            {collections.length === 0 ? <FieldHint>No hay temporadas creadas.</FieldHint> : null}
            {collections.map((collection) => (
              <Checkbox
                key={collection.id}
                label={collection.name}
                checked={values.collectionIds.includes(collection.id)}
                onChange={(event) =>
                  set(
                    "collectionIds",
                    event.target.checked
                      ? [...values.collectionIds, collection.id]
                      : values.collectionIds.filter((id) => id !== collection.id),
                  )
                }
              />
            ))}
          </fieldset>
        </Card>

        <Card className="flex flex-col gap-4">
          <CardTitle>Entrega</CardTitle>
          <Label>
            Tipo
            <NativeSelect
              value={values.fulfillment}
              onChange={(event) => set("fulfillment", event.target.value as ProductFormValues["fulfillment"])}
            >
              {Object.entries(fulfillmentLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Label>
          <Label>
            Días para tenerlo listo
            <Input
              type="number"
              min={0}
              max={60}
              value={values.leadTimeDays}
              aria-invalid={errors.leadTimeDays ? true : undefined}
              onChange={(event) => set("leadTimeDays", Number(event.target.value))}
            />
          </Label>
        </Card>

        <Card className="flex flex-col gap-4">
          <CardTitle>SEO</CardTitle>
          <Label>
            Título
            <Input value={values.seoTitle} maxLength={70} onChange={(event) => set("seoTitle", event.target.value)} />
            <FieldHint>{values.seoTitle.length} de 70 caracteres.</FieldHint>
          </Label>
          <Label>
            Descripción
            <Textarea rows={3} value={values.seoDescription} maxLength={160} onChange={(event) => set("seoDescription", event.target.value)} />
            <FieldHint>{values.seoDescription.length} de 160 caracteres.</FieldHint>
          </Label>
        </Card>
      </div>
    </form>
  );
}
