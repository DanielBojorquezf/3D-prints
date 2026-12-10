"use client";

import { contentSectionLabels, type ContentBlocks, type ContentSection } from "@impresiones/shared";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";

import { moveSection, saveContent, setSectionVisibility, type ContentState } from "@/app/admin/contenido/actions";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, Checkbox, FieldHint, Label, NativeSelect, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

type Option = { value: string; label: string };

export type SectionRow<S extends ContentSection = ContentSection> = {
  section: S;
  draft: ContentBlocks[S];
  isVisible: boolean;
  hasUnpublished: boolean;
  publishedAt: string | null;
};

const initial: ContentState = { ok: false, message: "" };

export function ContentEditor({
  row,
  first,
  last,
  productOptions,
  collectionOptions,
}: {
  row: SectionRow;
  first: boolean;
  last: boolean;
  productOptions: Option[];
  collectionOptions: Option[];
}) {
  const [value, setValue] = useState<Record<string, unknown>>(row.draft as Record<string, unknown>);
  const [state, action, pending] = useActionState(saveContent, initial);
  const [visibility, startVisibility] = useTransition();
  const [sideMessage, setSideMessage] = useState("");

  const text = (key: string) => String(value[key] ?? "");
  const setKey = (key: string, next: unknown) => setValue((current) => ({ ...current, [key]: next }));
  const list = <T,>(key: string) => (Array.isArray(value[key]) ? (value[key] as T[]) : []);

  const textField = (key: string, label: string, opts: { area?: boolean; max?: number; hint?: string } = {}) => (
    <Label key={key}>
      {label}
      {opts.area ? (
        <Textarea rows={3} value={text(key)} maxLength={opts.max} onChange={(event) => setKey(key, event.target.value)} />
      ) : (
        <Input value={text(key)} maxLength={opts.max} onChange={(event) => setKey(key, event.target.value)} />
      )}
      {opts.hint || opts.max ? (
        <FieldHint>{opts.hint ?? `${text(key).length} de ${opts.max} caracteres.`}</FieldHint>
      ) : null}
    </Label>
  );

  /** Lista editable de pares (dato y etiqueta, título y texto…) con límite de elementos. */
  const pairList = (
    key: string,
    legend: string,
    [first, second]: [{ key: string; label: string; max: number }, { key: string; label: string; max: number }],
    maxItems: number,
    hint?: string,
  ) => {
    const items = list<Record<string, string>>(key);
    const update = (index: number, field: string, next: string) =>
      setKey(key, items.map((item, i) => (i === index ? { ...item, [field]: next } : item)));
    return (
      <fieldset key={key} className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{legend}</legend>
        {items.map((item, index) => (
          <div key={index} className="grid items-end gap-2 rounded-lg border p-3 md:grid-cols-[180px_1fr_auto]">
            <Label>
              {first.label}
              <Input value={item[first.key] ?? ""} maxLength={first.max} onChange={(event) => update(index, first.key, event.target.value)} />
            </Label>
            <Label>
              {second.label}
              <Input value={item[second.key] ?? ""} maxLength={second.max} onChange={(event) => update(index, second.key, event.target.value)} />
            </Label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Quitar ${legend.toLowerCase()} ${index + 1}`}
              onClick={() => setKey(key, items.filter((_, i) => i !== index))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={items.length >= maxItems}
          onClick={() => setKey(key, [...items, { [first.key]: "", [second.key]: "" }])}
        >
          <Plus /> Agregar
        </Button>
        <FieldHint>{hint ?? `Hasta ${maxItems}.`}</FieldHint>
      </fieldset>
    );
  };

  const factFields: [{ key: string; label: string; max: number }, { key: string; label: string; max: number }] = [
    { key: "value", label: "Dato", max: 20 },
    { key: "label", label: "Explicación", max: 60 },
  ];

  function fields() {
    switch (row.section) {
      case "announcement":
        return textField("text", "Texto del anuncio", { max: 140, hint: "Déjalo vacío para no mostrar la barra." });
      case "hero": {
        const colors = list<{ name: string; hex: string }>("colors");
        return (
          <>
            {textField("title", "Titular", { max: 60 })}
            {textField("subtitle", "Texto de apoyo", { area: true, max: 160 })}
            <Label>
              Producto del personalizador
              <NativeSelect value={text("product_slug")} onChange={(event) => setKey("product_slug", event.target.value)}>
                {productOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </NativeSelect>
            </Label>
            {textField("default_text", "Nombre de ejemplo", { max: 14 })}
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Colores de muestra</legend>
              {colors.map((color, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={`Color ${index + 1}`}
                    value={color.hex}
                    onChange={(event) =>
                      setKey("colors", colors.map((item, i) => (i === index ? { ...item, hex: event.target.value.toUpperCase() } : item)))
                    }
                    className="h-8 w-10 rounded border"
                  />
                  <Input
                    aria-label={`Nombre del color ${index + 1}`}
                    value={color.name}
                    onChange={(event) =>
                      setKey("colors", colors.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${color.name}`}
                    disabled={colors.length === 1}
                    onClick={() => setKey("colors", colors.filter((_, i) => i !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                disabled={colors.length >= 8}
                onClick={() => setKey("colors", [...colors, { name: "Nuevo", hex: "#5E6A78" }])}
              >
                <Plus /> Agregar color
              </Button>
              <FieldHint>Hasta 8. En la fase 4 salen del inventario de filamentos.</FieldHint>
            </fieldset>
            <Label>
              Qué muestra el hero
              <NativeSelect value={text("mode") || "customizer"} onChange={(event) => setKey("mode", event.target.value)}>
                <option value="customizer">Personalizador 3D del producto</option>
                <option value="image">Foto o time-lapse (modo alterno)</option>
              </NativeSelect>
              <FieldHint>Si el producto no tiene vista 3D, la tienda usa el modo alterno sola.</FieldHint>
            </Label>
            {textField("image_url", "Foto del modo alterno", { max: 300, hint: "Ruta que empiece con / o enlace https://. Vacío: usa la foto del primer producto." })}
            {textField("image_alt", "Descripción de la foto o del video", { max: 160 })}
            {textField("video_url", "Time-lapse en video (opcional)", { max: 300, hint: "MP4 corto, sin audio. Tiene prioridad sobre la foto." })}
          </>
        );
      }
      case "season":
        return (
          <Label>
            Temporada que se muestra
            <NativeSelect value={text("collection_slug")} onChange={(event) => setKey("collection_slug", event.target.value)}>
              <option value="">La vigente de mayor prioridad</option>
              {collectionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
            <FieldHint>Solo aparece si está dentro de sus fechas y tiene productos publicados.</FieldHint>
          </Label>
        );
      case "featured":
        return (
          <>
            {textField("title", "Título", { max: 60 })}
            {textField("subtitle", "Texto de apoyo", { area: true, max: 160 })}
          </>
        );
      case "workshop":
        return (
          <>
            {textField("title", "Título", { max: 60 })}
            {textField("body", "Texto", { area: true, max: 400 })}
            {pairList("facts", "Datos de la impresora", factFields, 6)}
            {pairList(
              "materials",
              "Materiales",
              [
                { key: "name", label: "Material", max: 30 },
                { key: "body", label: "Para qué sirve", max: 160 },
              ],
              6,
            )}
            <FieldHint>
              La sección muestra el título, el texto y el time-lapse. Los datos de la impresora y los materiales aparecen en
              «Preguntas», como respuestas cerradas. Los time-lapses se suben como imágenes de tipo «time-lapse» en cada producto.
            </FieldHint>
          </>
        );
      case "special_orders":
        return (
          <>
            {textField("title", "Título", { max: 60 })}
            {textField("body", "Texto", { area: true, max: 240 })}
            {pairList(
              "examples",
              "Ejemplos de piezas",
              [
                { key: "title", label: "Pieza", max: 60 },
                { key: "body", label: "Cómo la hacemos", max: 160 },
              ],
              6,
            )}
          </>
        );
      case "legal_privacidad":
      case "legal_terminos":
      case "legal_envios":
        return (
          <>
            {textField("title", "Título", { max: 80 })}
            {textField("review_note", "Aviso de revisión", { max: 200, hint: "Se muestra arriba del texto. Quítalo cuando lo revise un abogado." })}
            <Label>
              Texto
              <Textarea rows={14} value={text("body")} maxLength={20000} onChange={(event) => setKey("body", event.target.value)} />
              <FieldHint>Separa párrafos con una línea en blanco. «## » al inicio crea un subtítulo y «- » una lista.</FieldHint>
            </Label>
          </>
        );
      case "how": {
        const steps = list<{ title: string; body: string }>("steps");
        return (
          <>
            {textField("title", "Título", { max: 60 })}
            {steps.map((step, index) => (
              <div key={index} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[180px_1fr]">
                <Label>
                  Paso {index + 1}
                  <Input
                    value={step.title}
                    onChange={(event) =>
                      setKey("steps", steps.map((item, i) => (i === index ? { ...item, title: event.target.value } : item)))
                    }
                  />
                </Label>
                <Label>
                  Explicación
                  <Input
                    value={step.body}
                    onChange={(event) =>
                      setKey("steps", steps.map((item, i) => (i === index ? { ...item, body: event.target.value } : item)))
                    }
                  />
                </Label>
              </div>
            ))}
          </>
        );
      }
      case "faq": {
        const items = list<{ q: string; a: string }>("items");
        return (
          <>
            {textField("title", "Título", { max: 60 })}
            {items.map((item, index) => (
              <div key={index} className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex items-end gap-2">
                  <Label className="flex-1">
                    Pregunta
                    <Input
                      value={item.q}
                      onChange={(event) =>
                        setKey("items", items.map((entry, i) => (i === index ? { ...entry, q: event.target.value } : entry)))
                      }
                    />
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar pregunta ${index + 1}`}
                    onClick={() => setKey("items", items.filter((_, i) => i !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <Label>
                  Respuesta
                  <Textarea
                    rows={2}
                    value={item.a}
                    onChange={(event) =>
                      setKey("items", items.map((entry, i) => (i === index ? { ...entry, a: event.target.value } : entry)))
                    }
                  />
                </Label>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              disabled={items.length >= 12}
              onClick={() => setKey("items", [...items, { q: "", a: "" }])}
            >
              <Plus /> Agregar pregunta
            </Button>
          </>
        );
      }
      case "footer":
        return (
          <>
            {textField("blurb", "Texto del pie", { area: true, max: 200 })}
            {textField("whatsapp", "WhatsApp", { hint: "Con lada, por ejemplo +52 55 1234 5678." })}
            {textField("instagram", "Instagram (enlace completo)")}
            {textField("facebook", "Facebook (enlace completo)")}
            {textField("email", "Correo de contacto", { max: 120 })}
            {textField("zone", "Zona de entrega", { area: true, max: 160 })}
            {textField("hours", "Horario", { max: 120, hint: "Por ejemplo: Lunes a sábado, 10:00 a 18:00." })}
          </>
        );
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">{contentSectionLabels[row.section]}</h2>
          {row.hasUnpublished ? <Badge variant="warning">Cambios sin publicar</Badge> : null}
          {!row.isVisible ? <Badge variant="outline">Oculta</Badge> : null}
        </div>
        <div className="flex items-center gap-1">
          <Checkbox
            label="Visible"
            checked={row.isVisible}
            disabled={visibility}
            onChange={(event) => {
              const next = event.target.checked;
              startVisibility(async () => setSideMessage((await setSectionVisibility(row.section, next)).message));
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Subir sección"
            disabled={first || visibility}
            onClick={() => startVisibility(async () => setSideMessage((await moveSection(row.section, "up")).message))}
          >
            <ArrowUp />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Bajar sección"
            disabled={last || visibility}
            onClick={() => startVisibility(async () => setSideMessage((await moveSection(row.section, "down")).message))}
          >
            <ArrowDown />
          </Button>
        </div>
      </div>

      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="section" value={row.section} />
        <input type="hidden" name="payload" value={JSON.stringify(value)} />
        {fields()}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" name="intent" value="draft" variant="outline" disabled={pending}>
            Guardar borrador
          </Button>
          <Button type="submit" name="intent" value="publish" disabled={pending}>
            Publicar sección
          </Button>
          <p role="status" className={`text-sm ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
            {state.message || sideMessage}
          </p>
        </div>
        {row.publishedAt ? (
          <FieldHint>
            Publicada el{" "}
            {new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" }).format(
              new Date(row.publishedAt),
            )}
            .
          </FieldHint>
        ) : null}
      </form>
    </Card>
  );
}
