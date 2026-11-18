"use client";

import { licenseLabels } from "@impresiones/shared";
import { useActionState, useState } from "react";

import {
  createModelUploadUrl,
  createParametricModel,
  registerUploadedModel,
  type NewModelState,
} from "@/app/admin/lab/nuevo/actions";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, Checkbox, FieldHint, Label, NativeSelect, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { createClient } from "@/lib/supabase/browser";

const initial: NewModelState = { ok: false, message: "" };

type Template = { versionId: string; name: string; generator: string };

function FieldError({ message }: { message?: string }) {
  return message ? <FieldHint className="text-destructive">{message}</FieldHint> : null;
}

function CommonFields({ errors }: { errors: Record<string, string> }) {
  return (
    <>
      <Label>
        Nombre
        <Input name="name" required aria-invalid={errors.name ? true : undefined} placeholder="Llavero de corazón" />
        <FieldError message={errors.name} />
      </Label>
      <Label>
        Etiquetas
        <Input name="tags" placeholder="llavero, navidad, personalizable" />
        <FieldHint>Separadas por comas. Sirven para buscar en la biblioteca.</FieldHint>
      </Label>
    </>
  );
}

export function NewModelForm({ templates }: { templates: Template[] }) {
  const [mode, setMode] = useState<"file" | "parametric">("file");
  const [license, setLicense] = useState<keyof typeof licenseLabels>("unknown");
  const [path, setPath] = useState("");
  const [fileName, setFileName] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [fileState, fileAction, filePending] = useActionState(registerUploadedModel, initial);
  const [paramState, paramAction, paramPending] = useActionState(createParametricModel, initial);
  const fileErrors = fileState.fieldErrors ?? {};
  const paramErrors = paramState.fieldErrors ?? {};
  const thirdParty = license !== "own";

  async function upload(file: File) {
    setUploading(true);
    setPath("");
    setFileName(file.name);
    setUploadMessage("Preparando la subida.");
    try {
      const prepared = await createModelUploadUrl({ fileName: file.name, size: file.size });
      if (!prepared.ok) {
        setUploadMessage(prepared.message);
        return;
      }
      setUploadMessage(`Subiendo ${file.name} (${(file.size / 1048576).toFixed(1)} MB).`);
      const { error } = await createClient().storage.from("models").uploadToSignedUrl(prepared.path, prepared.token, file, {
        contentType: "application/octet-stream",
      });
      if (error) {
        setUploadMessage(`No se subió el archivo: ${error.message}. Revisa tu conexión e intenta de nuevo.`);
        return;
      }
      setPath(prepared.path);
      setUploadMessage("Archivo subido. Completa la licencia y guarda el modelo.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div role="radiogroup" aria-label="Tipo de alta" className="flex flex-wrap gap-2">
        <Button type="button" variant={mode === "file" ? "default" : "outline"} aria-pressed={mode === "file"} onClick={() => setMode("file")}>
          Subir archivo
        </Button>
        <Button
          type="button"
          variant={mode === "parametric" ? "default" : "outline"}
          aria-pressed={mode === "parametric"}
          onClick={() => setMode("parametric")}
        >
          Generador paramétrico
        </Button>
      </div>

      {mode === "file" ? (
        <form action={fileAction} className="flex flex-col gap-4">
          <input type="hidden" name="path" value={path} />
          <Card className="flex flex-col gap-4">
            <CardTitle>Archivo</CardTitle>
            <Label>
              STL, 3MF, STEP u OBJ
              <input
                type="file"
                accept=".stl,.3mf,.step,.stp,.obj"
                disabled={uploading}
                className="text-sm"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
              <FieldHint>Hasta 200 MB. Se sube directo al almacenamiento privado; el worker lo analiza al guardar.</FieldHint>
            </Label>
            {uploadMessage ? (
              <p role="status" className="text-sm">
                {uploadMessage}
              </p>
            ) : null}
            <CommonFields errors={fileErrors} />
          </Card>

          <Card className="flex flex-col gap-4">
            <CardTitle>Licencia</CardTitle>
            <p className="text-sm text-muted-foreground">
              Si el modelo no es tuyo, la licencia, la URL de origen y el autor son obligatorios. Con licencia no comercial o desconocida queda en la
              biblioteca, pero ningún producto ligado se puede publicar.
            </p>
            <Label>
              Tipo de licencia
              <NativeSelect name="license" value={license} onChange={(event) => setLicense(event.target.value as keyof typeof licenseLabels)}>
                {Object.entries(licenseLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {value === "own" ? "Propia (lo diseñamos nosotros)" : label}
                  </option>
                ))}
              </NativeSelect>
            </Label>
            {thirdParty ? (
              <>
                <Label>
                  URL de origen
                  <Input name="sourceUrl" type="url" placeholder="https://makerworld.com/…" aria-invalid={fileErrors.sourceUrl ? true : undefined} />
                  <FieldError message={fileErrors.sourceUrl} />
                </Label>
                <Label>
                  Autor
                  <Input name="author" aria-invalid={fileErrors.author ? true : undefined} />
                  <FieldError message={fileErrors.author} />
                </Label>
                <Label>
                  Nombre de la licencia
                  <Input name="licenseName" placeholder="CC BY 4.0" />
                </Label>
                <Label>
                  Enlace a la licencia o al recibo
                  <Input name="licenseUrl" type="url" placeholder="https://" aria-invalid={fileErrors.licenseUrl ? true : undefined} />
                  <FieldError message={fileErrors.licenseUrl} />
                </Label>
                <Label>
                  Atribución que se muestra en la tienda
                  <Textarea name="attributionText" rows={2} aria-invalid={fileErrors.attributionText ? true : undefined} />
                  <FieldError message={fileErrors.attributionText} />
                </Label>
                <Checkbox name="hasThirdPartyIp" label="Usa un personaje, marca o logo de terceros" />
              </>
            ) : null}
          </Card>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!path || uploading || filePending}>
              {filePending ? "Guardando modelo" : "Guardar modelo y analizar"}
            </Button>
            {!path && fileName ? <span className="text-sm text-muted-foreground">Espera a que termine la subida.</span> : null}
            <p role="status" className={`text-sm ${fileState.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
              {fileState.message}
            </p>
          </div>
        </form>
      ) : (
        <form action={paramAction} className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <CardTitle>Generador de printlab</CardTitle>
            <CommonFields errors={paramErrors} />
            <Label>
              Partir de una plantilla
              <NativeSelect name="templateVersionId" defaultValue="">
                <option value="">Sin plantilla (escribo el generador)</option>
                {templates.map((template) => (
                  <option key={template.versionId} value={template.versionId}>
                    {template.name} · {template.generator}
                  </option>
                ))}
              </NativeSelect>
              <FieldHint>Copia el manifiesto (parámetros, partes y zonas de texto) para editarlo después.</FieldHint>
            </Label>
            <Label>
              Generador
              <Input name="generator" placeholder="printlab.llavero_nombre" aria-invalid={paramErrors.generator ? true : undefined} />
              <FieldError message={paramErrors.generator} />
              <FieldHint>Solo si no eliges plantilla. Después escribe su manifiesto en «Plantillizar».</FieldHint>
            </Label>
          </Card>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={paramPending}>
              {paramPending ? "Creando modelo" : "Crear modelo y generar"}
            </Button>
            <p role="status" className="text-sm text-destructive">
              {paramState.message}
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
