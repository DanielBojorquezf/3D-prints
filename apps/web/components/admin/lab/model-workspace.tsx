"use client";

import type { Manifest, ParamValue } from "@impresiones/shared";
import { useMemo, useState } from "react";

import { AttachMeshForm } from "@/components/admin/lab/attach-mesh-form";
import { DraftsPanel, type DraftItem } from "@/components/admin/lab/drafts-panel";
import { EditForm, type EditPreview } from "@/components/admin/lab/edit-form";
import { LabChat, type ChatMessage } from "@/components/admin/lab/lab-chat";
import { ModelViewer, type ApproxPreview, type ViewerSource } from "@/components/admin/lab/viewer/model-viewer";
import { Card, CardTitle } from "@/components/admin/ui/form-controls";
import type { LabFilament } from "@/lib/lab/filaments";

export type WorkspaceDraft = DraftItem & { source: ViewerSource };

type Props = {
  modelId: string;
  versionId: string;
  manifest: Manifest | null;
  params: Record<string, ParamValue>;
  filamentMap: Record<string, string>;
  filaments: LabFilament[];
  bbox: { x: number; y: number; z: number } | null;
  versionSource: ViewerSource;
  versionRenderUrl: string | null;
  posterUrl: string | null;
  posterLabel: string | null;
  threeMfUrl: string | null;
  drafts: WorkspaceDraft[];
  products: { id: string; name: string }[];
  canCreateVariant: boolean;
  chat: { threadId: string | null; messages: ChatMessage[]; unavailable: string | null; spendWarning: string | null };
};

export function ModelWorkspace(props: Props) {
  const { manifest, filaments, drafts } = props;
  const [preview, setPreview] = useState<EditPreview | null>(null);
  const [selectedDraft, setSelectedDraft] = useState<string | null>(null);
  const hex = (id: string | undefined) => filaments.find((filament) => filament.id === id)?.hex;

  const map = preview?.filamentMap ?? props.filamentMap;
  const partColors = useMemo(() => {
    const colors: Record<string, string> = {};
    for (const part of manifest?.parts ?? []) colors[part.id] = hex(map[part.id]) ?? "#B8C2CC";
    return colors;
  }, [manifest, map]); // eslint-disable-line react-hooks/exhaustive-deps

  const draft = drafts.find((item) => item.id === selectedDraft) ?? null;
  const dirty = preview !== null && (JSON.stringify(preview.params) !== JSON.stringify(props.params) || preview.scalePct !== 100);

  const approx = useMemo<ApproxPreview | null>(() => {
    if (!dirty) return null;
    if (!manifest || manifest.kind !== "parametric") return null;
    const params = preview?.params ?? props.params;
    const zone = manifest.text_zones[0];
    const text = zone?.param ? params[zone.param] : undefined;
    const base = manifest.parts[0];
    return {
      text: typeof text === "string" ? text : undefined,
      textColor: zone ? partColors[zone.part] : undefined,
      baseColor: base ? partColors[base.id] : undefined,
      plate: props.bbox ? [props.bbox.x, props.bbox.y, Math.max(props.bbox.z - 1.5, 1)] : undefined,
      scale: (preview?.scalePct ?? 100) / 100,
    };
  }, [manifest, preview, props.params, props.bbox, partColors, dirty]);

  const source = draft?.source ?? (approx ? null : props.versionSource);
  const latestDraft = drafts[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <CardTitle>{draft ? "Borrador" : approx ? "Vista aproximada" : "Versión actual"}</CardTitle>
            {draft ? (
              <button type="button" className="text-sm text-primary underline-offset-4 hover:underline" onClick={() => setSelectedDraft(null)}>
                Volver a la versión
              </button>
            ) : null}
            {approx ? <span className="text-xs text-muted-foreground">El render real aparece al crear el borrador.</span> : null}
            {!source && !approx && props.posterUrl ? (
              <span className="text-xs text-muted-foreground">Foto de referencia. El visor 3D aparece cuando el archivo está en el taller.</span>
            ) : null}
          </div>
          <ModelViewer
            source={source}
            partColors={partColors}
            approx={source ? null : approx}
            posterUrl={source || approx ? null : props.posterUrl}
            posterLabel={props.posterLabel}
          />
          <AttachMeshForm modelId={props.modelId} threeMfUrl={props.threeMfUrl} />
        </Card>
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <h2 className="mb-2 text-base font-semibold">Asistente</h2>
          <LabChat
            modelId={props.modelId}
            versionId={props.versionId}
            initialThreadId={props.chat.threadId}
            initialMessages={props.chat.messages}
            unavailable={props.chat.unavailable}
            spendWarning={props.chat.spendWarning}
            latestDraft={latestDraft ? { id: latestDraft.id, status: latestDraft.status, steps: latestDraft.steps, renderUrl: latestDraft.renderUrl } : null}
            beforeRenderUrl={props.versionRenderUrl}
          />
        </aside>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle className="mb-3">Editar</CardTitle>
          {manifest ? (
            <EditForm
              key={props.versionId}
              modelId={props.modelId}
              versionId={props.versionId}
              manifest={manifest}
              params={props.params}
              filamentMap={props.filamentMap}
              filaments={filaments}
              bboxMm={props.bbox}
              onPreview={setPreview}
              onDraftCreated={() => setPreview(null)}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Este modelo paramétrico no tiene manifiesto. Plantillízalo para generar el formulario.</p>
          )}
        </Card>
        <Card>
          <CardTitle className="mb-3">Borradores</CardTitle>
          <DraftsPanel
            drafts={drafts}
            selectedId={selectedDraft}
            onSelect={setSelectedDraft}
            products={props.products}
            canCreateVariant={props.canCreateVariant}
          />
        </Card>
      </div>
    </div>
  );
}
