"use client";

import {
  allowedOperations,
  charsets,
  faceLabels,
  validateOperations,
  type FilamentOption,
  type Manifest,
  type Operation,
  type ParamValue,
} from "@impresiones/shared";
import { useMemo, useState, useTransition } from "react";

import { createDraftAction } from "@/app/admin/lab/[id]/actions";
import { Button } from "@/components/admin/ui/button";
import { Checkbox, FieldHint, Label, NativeSelect } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

export type EditPreview = { params: Record<string, ParamValue>; filamentMap: Record<string, string>; scalePct: number };

type Props = {
  modelId: string;
  versionId: string;
  manifest: Manifest;
  params: Record<string, ParamValue>;
  filamentMap: Record<string, string>;
  filaments: FilamentOption[];
  bboxMm: { x: number; y: number; z: number } | null;
  onPreview: (preview: EditPreview) => void;
  onDraftCreated: (draftId: string) => void;
};

const faces = Object.keys(faceLabels) as (keyof typeof faceLabels)[];

export function EditForm({ modelId, versionId, manifest, params: baseParams, filamentMap: baseMap, filaments, bboxMm, onPreview, onDraftCreated }: Props) {
  const allowed = useMemo(() => new Set(allowedOperations(manifest)), [manifest]);
  const [params, setParams] = useState(baseParams);
  const [map, setMap] = useState(baseMap);
  const [scalePct, setScalePct] = useState(100);
  const [rotateZ, setRotateZ] = useState(0);
  const [face, setFace] = useState<string>("");
  const [repair, setRepair] = useState(false);
  const [text, setText] = useState({ text: "", face: "top", size_mm: 8, depth_mm: 1, mode: "emboss" as "emboss" | "engrave" });
  const [hole, setHole] = useState({ enabled: false, diameter_mm: 4, position: "top_center" as "top_center" | "top_left" | "top_right" | "center" });
  const [result, setResult] = useState<{ ok: boolean; message: string; errors?: string[]; warnings?: string[] } | null>(null);
  const [pending, startTransition] = useTransition();

  const update = (next: Partial<EditPreview>) => {
    const preview = { params, filamentMap: map, scalePct, ...next };
    onPreview(preview);
  };

  const operations = useMemo<Operation[]>(() => {
    const ops: Operation[] = [];
    const changed = Object.fromEntries(Object.entries(params).filter(([key, value]) => baseParams[key] !== value));
    const zoneByParam = new Map(manifest.text_zones.filter((zone) => zone.param).map((zone) => [zone.param as string, zone.id]));
    const rest: Record<string, ParamValue> = {};
    for (const [key, value] of Object.entries(changed)) {
      const zone = zoneByParam.get(key);
      if (zone && typeof value === "string" && allowed.has("set_text")) ops.push({ op: "set_text", zone, text: value });
      else rest[key] = value;
    }
    if (Object.keys(rest).length) ops.push({ op: "set_params", params: rest });
    for (const [part, filamentId] of Object.entries(map)) {
      if (baseMap[part] !== filamentId) ops.push({ op: "set_part_filament", part, filament_id: filamentId });
    }
    if (scalePct !== 100) ops.push({ op: "scale", factor: scalePct / 100 });
    if (rotateZ !== 0) ops.push({ op: "rotate", x_deg: 0, y_deg: 0, z_deg: rotateZ });
    if (face) ops.push({ op: "place_on_face", face: face as keyof typeof faceLabels });
    if (text.text.trim()) ops.push({ op: "add_text", text: text.text.trim(), face: text.face as keyof typeof faceLabels, size_mm: text.size_mm, depth_mm: text.depth_mm, mode: text.mode });
    if (hole.enabled) ops.push({ op: "add_hole", diameter_mm: hole.diameter_mm, purpose: "hang", position: hole.position });
    if (repair) ops.push({ op: "repair" });
    return ops;
  }, [params, map, scalePct, rotateZ, face, text, hole, repair, baseParams, baseMap, manifest, allowed]);

  const check = useMemo(
    () => (operations.length ? validateOperations(manifest, operations, { actor: "staff", params: baseParams, filamentMap: baseMap, filaments, bboxMm }) : null),
    [operations, manifest, baseParams, baseMap, filaments, bboxMm],
  );

  const reset = () => {
    setParams(baseParams);
    setMap(baseMap);
    setScalePct(100);
    setRotateZ(0);
    setFace("");
    setRepair(false);
    setText({ ...text, text: "" });
    setHole({ ...hole, enabled: false });
    setResult(null);
    onPreview({ params: baseParams, filamentMap: baseMap, scalePct: 100 });
  };

  const submit = () =>
    startTransition(async () => {
      const response = await createDraftAction({ modelId, versionId, operations });
      setResult(response);
      if (response.ok && response.id) onDraftCreated(response.id);
    });

  const paramEntries = Object.entries(manifest.params);
  const colorOptions = filaments.map((filament) => (
    <option key={filament.id} value={filament.id} disabled={filament.stock_g === 0}>
      {filament.name}
      {filament.stock_g === 0 ? " (sin existencia)" : filament.stock_g !== null ? ` · ${Math.round(filament.stock_g)} g` : ""}
    </option>
  ));

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {paramEntries.length ? (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Parámetros</legend>
          {paramEntries.map(([key, def]) => {
            const id = `param-${key}`;
            const value = params[key];
            const label = def.label ?? key;
            if (def.type === "image") return <FieldHint key={key}>{label}: la imagen se elige al crear el pedido o desde el asistente.</FieldHint>;
            if (def.type === "boolean") {
              return (
                <Checkbox
                  key={key}
                  label={label}
                  checked={value === true}
                  onChange={(event) => {
                    const next = { ...params, [key]: event.currentTarget.checked };
                    setParams(next);
                    update({ params: next });
                  }}
                />
              );
            }
            return (
              <div key={key} className="space-y-1">
                <Label htmlFor={id}>
                  {label}
                  {def.type === "number" && def.unit === "mm" ? " (mm)" : def.type === "number" && def.unit === "deg" ? " (°)" : ""}
                </Label>
                {def.type === "enum" ? (
                  <NativeSelect
                    id={id}
                    value={String(value ?? def.default)}
                    onChange={(event) => {
                      const next = { ...params, [key]: event.target.value };
                      setParams(next);
                      update({ params: next });
                    }}
                  >
                    {def.values.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <Input
                    id={id}
                    type={def.type === "number" ? "number" : "text"}
                    value={String(value ?? "")}
                    min={def.type === "number" ? def.min : undefined}
                    max={def.type === "number" ? def.max : undefined}
                    step={def.type === "number" ? (def.step ?? "any") : undefined}
                    maxLength={def.type === "string" ? def.max_len : undefined}
                    onChange={(event) => {
                      const raw = event.target.value;
                      const next = { ...params, [key]: def.type === "number" ? (raw === "" ? 0 : Number(raw)) : raw };
                      setParams(next);
                      update({ params: next });
                    }}
                  />
                )}
                <FieldHint>
                  {def.help ??
                    (def.type === "number"
                      ? `Entre ${def.min} y ${def.max}.`
                      : def.type === "string"
                        ? `${def.min_len}–${def.max_len} caracteres. ${charsets[def.charset].description}`
                        : null)}
                  {def.customer_editable ? " El cliente puede cambiarlo." : ""}
                </FieldHint>
              </div>
            );
          })}
        </fieldset>
      ) : null}

      {allowed.has("set_part_filament") ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Colores por parte</legend>
          {manifest.parts.map((part) => (
            <div key={part.id} className="flex items-center gap-2">
              <span
                className="size-4 shrink-0 rounded-full border"
                style={{ background: filaments.find((filament) => filament.id === map[part.id])?.hex ?? "#CDD5DD" }}
                aria-hidden
              />
              <Label htmlFor={`part-${part.id}`} className="w-28 shrink-0">
                {part.label}
              </Label>
              <NativeSelect
                id={`part-${part.id}`}
                value={map[part.id] ?? ""}
                onChange={(event) => {
                  const next = { ...map, [part.id]: event.target.value };
                  setMap(next);
                  update({ filamentMap: next });
                }}
              >
                <option value="" disabled>
                  Elige un filamento
                </option>
                {colorOptions}
              </NativeSelect>
            </div>
          ))}
        </fieldset>
      ) : null}

      {allowed.has("scale") || allowed.has("rotate") || allowed.has("place_on_face") ? (
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-medium">Tamaño y orientación</legend>
          {allowed.has("scale") ? (
            <div className="space-y-1">
              <Label htmlFor="scale">Escala (%)</Label>
              <Input
                id="scale"
                type="number"
                min={10}
                max={1000}
                value={scalePct}
                onChange={(event) => {
                  const next = Number(event.target.value) || 100;
                  setScalePct(next);
                  update({ scalePct: next });
                }}
              />
            </div>
          ) : null}
          {allowed.has("rotate") ? (
            <div className="space-y-1">
              <Label htmlFor="rotate">Girar en Z (°)</Label>
              <Input id="rotate" type="number" min={-360} max={360} step={15} value={rotateZ} onChange={(event) => setRotateZ(Number(event.target.value) || 0)} />
            </div>
          ) : null}
          {allowed.has("place_on_face") ? (
            <div className="space-y-1">
              <Label htmlFor="face">Apoyar en la cara</Label>
              <NativeSelect id="face" value={face} onChange={(event) => setFace(event.target.value)}>
                <option value="">Sin cambio</option>
                {faces.map((item) => (
                  <option key={item} value={item}>
                    {faceLabels[item]}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {allowed.has("add_text") ? (
        <fieldset className="grid gap-3 sm:grid-cols-4">
          <legend className="mb-2 text-sm font-medium">Agregar texto</legend>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="add-text">Texto</Label>
            <Input id="add-text" maxLength={60} value={text.text} onChange={(event) => setText({ ...text, text: event.target.value })} placeholder="Por ejemplo, Sofía" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="add-text-face">Cara</Label>
            <NativeSelect id="add-text-face" value={text.face} onChange={(event) => setText({ ...text, face: event.target.value })}>
              {faces.map((item) => (
                <option key={item} value={item}>
                  {faceLabels[item]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="add-text-size">Alto de letra (mm)</Label>
            <Input id="add-text-size" type="number" min={1} max={200} step={0.5} value={text.size_mm} onChange={(event) => setText({ ...text, size_mm: Number(event.target.value) || 1 })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="add-text-mode">Relieve</Label>
            <NativeSelect id="add-text-mode" value={text.mode} onChange={(event) => setText({ ...text, mode: event.target.value === "engrave" ? "engrave" : "emboss" })}>
              <option value="emboss">En relieve</option>
              <option value="engrave">Grabado</option>
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="add-text-depth">Profundidad (mm)</Label>
            <Input id="add-text-depth" type="number" min={0.2} max={20} step={0.2} value={text.depth_mm} onChange={(event) => setText({ ...text, depth_mm: Number(event.target.value) || 1 })} />
          </div>
        </fieldset>
      ) : null}

      {allowed.has("add_hole") || allowed.has("repair") ? (
        <fieldset className="flex flex-wrap items-end gap-4">
          <legend className="mb-2 text-sm font-medium">Otras operaciones</legend>
          {allowed.has("add_hole") ? (
            <>
              <Checkbox label="Agregar orificio para colgar" checked={hole.enabled} onChange={(event) => setHole({ ...hole, enabled: event.currentTarget.checked })} />
              {hole.enabled ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="hole-d">Diámetro (mm)</Label>
                    <Input id="hole-d" type="number" min={1} max={100} step={0.5} className="w-24" value={hole.diameter_mm} onChange={(event) => setHole({ ...hole, diameter_mm: Number(event.target.value) || 1 })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="hole-pos">Posición</Label>
                    <NativeSelect
                      id="hole-pos"
                      value={hole.position}
                      onChange={(event) => setHole({ ...hole, position: event.target.value as typeof hole.position })}
                    >
                      <option value="top_center">Arriba al centro</option>
                      <option value="top_left">Arriba a la izquierda</option>
                      <option value="top_right">Arriba a la derecha</option>
                      <option value="center">Centro</option>
                    </NativeSelect>
                  </div>
                </>
              ) : null}
            </>
          ) : null}
          {allowed.has("repair") ? (
            <Checkbox label="Reparar malla (cerrar huecos)" checked={repair} onChange={(event) => setRepair(event.currentTarget.checked)} />
          ) : null}
        </fieldset>
      ) : null}

      {check && !check.ok ? (
        <ul className="list-disc space-y-0.5 rounded-md border border-destructive/40 bg-destructive/5 p-3 pl-7 text-sm text-destructive">
          {check.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      {check?.warnings.length ? (
        <ul className="list-disc space-y-0.5 rounded-md border border-amber-300 bg-amber-50 p-3 pl-7 text-sm text-amber-900">
          {check.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending || !operations.length || (check !== null && !check.ok)}>
          {pending ? "Creando borrador…" : "Crear borrador"}
        </Button>
        <Button type="button" variant="ghost" onClick={reset} disabled={pending}>
          Restablecer
        </Button>
        {!operations.length ? <span className="text-xs text-muted-foreground">Cambia algún valor para crear un borrador.</span> : null}
        {result ? (
          <p className={`w-full text-sm ${result.ok ? "text-muted-foreground" : "text-destructive"}`} role="status">
            {result.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
