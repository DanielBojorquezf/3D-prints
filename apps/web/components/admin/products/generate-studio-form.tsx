"use client";

import { useState, useTransition } from "react";

import { generateStudioPhotoAction, uploadStudioReference } from "@/app/admin/productos/studio-actions";
import type { StudioAspect, StudioBackground } from "@/lib/catalog/studio-prompt";
import { Button } from "@/components/admin/ui/button";
import { FieldHint, Label, NativeSelect, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

type Props = {
  productId?: string;
  blocked: string | null;
  onPhoto: (photo: { path: string; alt: string }) => void;
};

/** Pide una foto de estudio. Queda en la galería; se publica al guardar el producto. */
export function GenerateStudioForm({ productId, blocked, onPhoto }: Props) {
  const [background, setBackground] = useState<StudioBackground>("estudio");
  const [backgroundNote, setBackgroundNote] = useState("");
  const [extras, setExtras] = useState("");
  const [pieceText, setPieceText] = useState("");
  const [aspect, setAspect] = useState<StudioAspect>("1:1");
  const [referencePath, setReferencePath] = useState<string | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (!productId) {
    return <FieldHint>Guarda el producto una vez para poder generar su foto.</FieldHint>;
  }
  if (blocked) return <p className="text-sm text-muted-foreground">{blocked}</p>;

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <p className="text-sm font-medium">Generar foto de la tienda</p>
      <FieldHint>
        Sube una foto de la pieza. Gemini la usa para conservar la forma y cambia el fondo. La foto generada se agrega a la galería; pulsa Guardar para dejarla en el producto.
      </FieldHint>
      <Label>
        Imagen de referencia
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={pending}
          className="text-sm"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            const preview = URL.createObjectURL(file);
            startTransition(async () => {
              const data = new FormData();
              data.set("file", file);
              const result = await uploadStudioReference(data);
              if (!result.ok || !result.path) {
                URL.revokeObjectURL(preview);
                setMessage({ ok: false, text: result.message });
                return;
              }
              setReferencePreview((current) => {
                if (current) URL.revokeObjectURL(current);
                return preview;
              });
              setReferencePath(result.path);
              setMessage({ ok: true, text: "Imagen de referencia lista." });
            });
          }}
        />
        <FieldHint>JPG, PNG o WEBP de hasta 8 MB. Puede ser una foto del objeto o una captura del visor.</FieldHint>
      </Label>
      {referencePreview ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local de un archivo recién elegido */}
          <img src={referencePreview} alt="" className="size-20 rounded-md border object-cover" />
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setReferencePath(null);
              setReferencePreview((current) => {
                if (current) URL.revokeObjectURL(current);
                return null;
              });
            }}
          >
            Quitar referencia
          </Button>
        </div>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Label>
          Fondo
          <NativeSelect value={background} onChange={(event) => setBackground(event.target.value as StudioBackground)}>
            <option value="estudio">Carbón de estudio, como las fotos actuales</option>
            <option value="escritorio">Sobre un escritorio</option>
            <option value="colgado">Colgado de un hilo</option>
            <option value="pared">En una pared clara</option>
            <option value="otro">Otro, lo describo</option>
          </NativeSelect>
        </Label>
        <Label>
          Formato
          <NativeSelect value={aspect} onChange={(event) => setAspect(event.target.value as StudioAspect)}>
            <option value="1:1">Cuadrada, para la ficha</option>
            <option value="16:9">Ancha, para la portada</option>
          </NativeSelect>
        </Label>
      </div>
      {background === "otro" ? (
        <Label>
          Cómo quieres el fondo
          <Input value={backgroundNote} maxLength={200} placeholder="Sobre un escritorio, junto a una ventana" onChange={(event) => setBackgroundNote(event.target.value)} />
        </Label>
      ) : null}
      <Label>
        Texto impreso en la pieza
        <Input value={pieceText} maxLength={40} placeholder="Sofía" onChange={(event) => setPieceText(event.target.value)} />
        <FieldHint>Déjalo vacío si la pieza no lleva letras.</FieldHint>
      </Label>
      <Label>
        Detalles extra
        <Textarea rows={2} value={extras} maxLength={400} placeholder="La esfera un poco más cerca, luz de tarde" onChange={(event) => setExtras(event.target.value)} />
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setMessage({ ok: true, text: "Generando la foto en alta. Puede tardar un minuto." });
              const result = await generateStudioPhotoAction({
                productId,
                background,
                backgroundNote,
                extras,
                pieceText,
                aspect,
                ...(referencePath ? { referencePath } : {}),
              });
              if (!result.ok) {
                setMessage({ ok: false, text: result.message });
                return;
              }
              onPhoto({ path: result.path, alt: result.alt });
              setMessage({ ok: true, text: "Foto agregada a la galería. Revísala y pulsa Guardar." });
            })
          }
        >
          {pending ? "Generando…" : "Generar con IA"}
        </Button>
        {message ? <FieldHint className={message.ok ? undefined : "text-destructive"}>{message.text}</FieldHint> : null}
      </div>
    </div>
  );
}
