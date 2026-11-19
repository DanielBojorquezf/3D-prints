import { describeOperation, licenseLabels } from "@impresiones/shared";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CostPanel } from "@/components/admin/lab/cost-panel";
import { JobStatus, type JobRow } from "@/components/admin/lab/job-status";
import type { ChatMessage } from "@/components/admin/lab/lab-chat";
import { LicenseForm } from "@/components/admin/lab/license-form";
import { licenseVariant, sourceLabel } from "@/components/admin/lab/license";
import { ModelWorkspace, type WorkspaceDraft } from "@/components/admin/lab/model-workspace";
import { VersionsPanel } from "@/components/admin/lab/versions-panel";
import type { ViewerSource } from "@/components/admin/lab/viewer/model-viewer";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { resolveModel } from "@/lib/ai/provider";
import { monthSpendUsd, spendStatus } from "@/lib/ai/spend";
import { catalogRoles, labRoles, requireRole } from "@/lib/auth";
import { catalogPhoto, coverLabel, pickCover } from "@/lib/lab/covers";
import { editableSummary } from "@/lib/lab/editable";
import { signModelPaths } from "@/lib/lab/data";
import { parseStoredOperations } from "@/lib/lab/drafts";
import { explainJobError } from "@/lib/lab/job-errors";
import { parseBBox, loadModelState } from "@/lib/lab/state";
import { getAiSettings, getPricingSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BED = 256;

type Paths = { preview_glb_path: string | null; output_3mf_path: string | null; source_path?: string | null };

function viewerSource(paths: Paths, signed: Map<string, string>): ViewerSource {
  if (paths.preview_glb_path && signed.get(paths.preview_glb_path)) return { url: signed.get(paths.preview_glb_path)!, format: "glb" };
  if (paths.output_3mf_path && signed.get(paths.output_3mf_path)) return { url: signed.get(paths.output_3mf_path)!, format: "3mf" };
  const source = paths.source_path;
  if (source && signed.get(source)) {
    if (/\.stl$/i.test(source)) return { url: signed.get(source)!, format: "stl" };
    if (/\.3mf$/i.test(source)) return { url: signed.get(source)!, format: "3mf" };
  }
  return null;
}

const draftStatuses = ["pending", "ready", "failed", "accepted", "discarded"] as const;
type DraftStatus = (typeof draftStatuses)[number];
const asDraftStatus = (value: string): DraftStatus => (draftStatuses as readonly string[]).includes(value) ? (value as DraftStatus) : "pending";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function ModelPage({ params, searchParams }: PageProps<"/admin/lab/[id]">) {
  const user = await requireRole(labRoles);
  const { id } = await params;
  const query = await searchParams;
  if (!uuid.test(id)) notFound();
  const requestedVersion = typeof query.v === "string" && uuid.test(query.v) ? query.v : null;
  const isCatalog = (catalogRoles as readonly string[]).includes(user.role ?? "");

  const supabase = await createClient();
  const state = await loadModelState(supabase, id, requestedVersion);
  if (!state) notFound();
  const { version } = state;

  const [{ data: model }, { data: drafts }, { data: jobs }, pricing, aiSettings, spent, { data: threads }] = await Promise.all([
    supabase
      .from("models")
      .select("*, model_versions ( id, variants ( id, sku, products ( id, name, product_images ( storage_path, sort ) ) ) )")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("model_drafts")
      .select("id, status, operations, warnings, preview_glb_path, output_3mf_path, render_png_path, job_id, created_at")
      .eq("model_id", id)
      .eq("base_version_id", version.id)
      .in("status", ["pending", "ready", "failed"])
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("jobs")
      .select("id, type, status, progress, message, error, created_at, model_version_id")
      .eq("model_id", id)
      .order("created_at", { ascending: false })
      .limit(8),
    getPricingSettings(supabase),
    getAiSettings(supabase),
    monthSpendUsd(supabase),
    supabase.from("lab_threads").select("id").eq("model_id", id).order("updated_at", { ascending: false }).limit(1),
  ]);
  if (!model) notFound();

  const threadId = threads?.[0]?.id ?? null;
  const [{ data: messageRows }, products, linkable] = await Promise.all([
    threadId
      ? supabase.from("lab_messages").select("content, role").eq("thread_id", threadId).in("role", ["user", "assistant"]).order("created_at").limit(60)
      : Promise.resolve({ data: [] as { content: unknown; role: string }[] }),
    isCatalog ? supabase.from("products").select("id, name").is("archived_at", null).order("name") : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    isCatalog
      ? supabase.from("variants").select("id, sku, name, products ( name )").is("archived_at", null).order("sku").limit(300)
      : Promise.resolve({ data: [] as { id: string; sku: string; name: string; products: { name: string } | null }[] }),
  ]);

  const draftJobs = new Map((jobs ?? []).map((job) => [job.id, job]));
  const signed = await signModelPaths(supabase, [
    version.preview_glb_path,
    version.output_3mf_path,
    version.source_path,
    version.render_png_path,
    ...(drafts ?? []).flatMap((draft) => [draft.preview_glb_path, draft.output_3mf_path, draft.render_png_path]),
  ]);

  const workspaceDrafts: WorkspaceDraft[] = (drafts ?? []).map((draft) => {
    const source = viewerSource(draft, signed);
    const job = draft.job_id ? draftJobs.get(draft.job_id) : undefined;
    return {
      id: draft.id,
      status: asDraftStatus(draft.status),
      steps: parseStoredOperations(draft.operations).map(describeOperation),
      warnings: Array.isArray(draft.warnings) ? draft.warnings.filter((item): item is string => typeof item === "string") : [],
      error: draft.status === "failed" ? explainJobError(job?.error ?? null) : null,
      createdAt: draft.created_at,
      hasPreview: source !== null,
      renderUrl: draft.render_png_path ? (signed.get(draft.render_png_path) ?? null) : null,
      source,
    };
  });

  const resolved = resolveModel(aiSettings);
  const spend = spendStatus(spent, aiSettings);
  const chatUnavailable = !resolved.ok
    ? resolved.message
    : !state.manifest
      ? "Plantilliza el modelo para que el asistente sepa qué puede editar."
      : spend.level === "blocked"
        ? spend.message
        : null;
  const chatMessages = (messageRows ?? []).flatMap((row) => {
    const content = row.content as Partial<ChatMessage> | null;
    return content && typeof content.id === "string" && Array.isArray(content.parts) ? [content as ChatMessage] : [];
  });

  const cover = pickCover({
    catalog: catalogPhoto(model.model_versions),
    renderUrl: version.render_png_path ? (signed.get(version.render_png_path) ?? null) : null,
    authorUrl: model.thumbnail_url,
  });
  const bbox = state.bbox ?? parseBBox(version.bbox_mm);
  const tooBig = bbox ? bbox.x > BED || bbox.y > BED || bbox.z > BED : false;
  const warnings = [
    ...(tooBig && bbox
      ? [`No cabe en la cama: mide ${bbox.x.toFixed(1)} × ${bbox.y.toFixed(1)} × ${bbox.z.toFixed(1)} mm y el máximo es ${BED} mm por lado. Escálalo o pártelo.`]
      : []),
    ...(version.is_manifold === false ? ["La malla no es cerrada (no manifold). Marca «Reparar malla» en el editor antes de rebanar."] : []),
    ...(state.manifestError ? [`El manifiesto guardado no es válido: ${state.manifestError}`] : []),
    ...(!state.templated && model.source_type !== "parametric" ? ["Sin plantillizar: solo se puede escalar, girar, reparar y separar por color. Plantillízalo para definir partes y zonas de texto."] : []),
  ];

  const variantsByVersion = new Map(model.model_versions.map((item) => [item.id, item.variants]));
  const versionRows = state.versions.map((item) => ({
    id: item.id,
    version: item.version,
    changeSummary: item.change_summary,
    createdAt: item.created_at,
    isManifold: item.is_manifold,
    templated: item.manifest !== null && typeof item.manifest === "object" && Object.keys(item.manifest).length > 0,
    variants: (variantsByVersion.get(item.id) ?? []).map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      productId: variant.products?.id ?? null,
      productName: variant.products?.name ?? "",
    })),
  }));

  return (
    <>
      <PageHeader
        title={model.name}
        description={
          <>
            v{version.version} ·{" "}
            <Link href="/admin/lab" className="underline">
              Volver a la biblioteca
            </Link>
          </>
        }
        actions={
          <Button asChild variant="outline">
            <Link href={`/admin/lab/${id}/plantilla?v=${version.id}`}>{state.templated ? "Editar manifiesto" : "Plantillizar"}</Link>
          </Button>
        }
      />

      <p className="mb-4 rounded-lg border bg-card p-3 text-sm">{editableSummary(state.manifest)}</p>
      {warnings.length ? (
        <ul className="mb-4 list-disc space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 pl-7 text-sm text-amber-900" role="status">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-col gap-4">
        <ModelWorkspace
          modelId={id}
          versionId={version.id}
          manifest={state.manifest}
          params={state.params}
          filamentMap={state.filamentMap}
          filaments={state.filaments}
          bbox={bbox}
          versionSource={viewerSource(version, signed)}
          versionRenderUrl={version.render_png_path ? (signed.get(version.render_png_path) ?? null) : null}
          posterUrl={cover?.url ?? null}
          posterLabel={cover ? coverLabel[cover.kind] : null}
          threeMfUrl={version.output_3mf_path ? (signed.get(version.output_3mf_path) ?? null) : null}
          drafts={workspaceDrafts}
          products={products.data ?? []}
          canCreateVariant={isCatalog}
          chat={{ threadId, messages: chatMessages, unavailable: chatUnavailable, spendWarning: spend.message }}
        />

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex flex-col gap-4">
            <Card>
              <CardTitle className="mb-3">Filamento y costo</CardTitle>
              <CostPanel
                modelId={id}
                versionId={version.id}
                slice={
                  state.slice
                    ? {
                        id: state.slice.id,
                        slots: state.slice.slots,
                        totalGrams: Number(state.slice.total_grams),
                        purgeGrams: Number(state.slice.purge_grams),
                        printSeconds: state.slice.print_seconds,
                        colorChanges: state.slice.color_changes,
                        plates: state.slice.plates,
                        source: state.slice.source,
                        createdAt: state.slice.created_at,
                      }
                    : null
                }
                filaments={state.filaments}
                filamentMap={state.filamentMap}
                pricing={pricing}
                licenseCentsPerUnit={model.license_cost_cents}
                profileName={state.profile?.name ?? null}
              />
            </Card>
            <Card>
              <CardTitle className="mb-3">Versiones</CardTitle>
              <VersionsPanel
                modelId={id}
                currentId={version.id}
                versions={versionRows}
                linkable={(linkable.data ?? []).map((variant) => ({ id: variant.id, label: `${variant.products?.name ?? ""} · ${variant.sku}` }))}
              />
            </Card>
          </div>

          <div className="flex flex-col gap-4">
            <Card>
              <CardTitle className="mb-3">Trabajos</CardTitle>
              <JobStatus modelId={id} versionId={version.id} initialJobs={(jobs ?? []) as JobRow[]} />
            </Card>
            <Card>
              <CardTitle>Licencia</CardTitle>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Origen</dt>
                <dd>{sourceLabel(model.source_type, model.source_url)}</dd>
                <dt className="text-muted-foreground">Autor</dt>
                <dd>{model.author ?? "Taller"}</dd>
                <dt className="text-muted-foreground">Licencia</dt>
                <dd className="flex flex-wrap gap-1">
                  <Badge variant={licenseVariant(model.license, model.has_third_party_ip)}>{model.license_name ?? licenseLabels[model.license]}</Badge>
                  {model.has_third_party_ip ? <Badge variant="destructive">Marca o personaje de terceros</Badge> : null}
                </dd>
                {model.attribution_text ? (
                  <>
                    <dt className="text-muted-foreground">Atribución</dt>
                    <dd>{model.attribution_text}</dd>
                  </>
                ) : null}
                {model.source_url ? (
                  <>
                    <dt className="text-muted-foreground">Fuente</dt>
                    <dd>
                      <a href={model.source_url} target="_blank" rel="noopener noreferrer" className="break-all underline">
                        {model.source_url}
                      </a>
                    </dd>
                  </>
                ) : null}
                {model.tags.length > 0 ? (
                  <>
                    <dt className="text-muted-foreground">Etiquetas</dt>
                    <dd>{model.tags.join(", ")}</dd>
                  </>
                ) : null}
              </dl>
              <p className="mt-4 mb-3 text-sm text-muted-foreground">
                Registra aquí la licencia comercial que compraste al autor o el permiso del dueño de la marca. El cambio queda en la bitácora.
              </p>
              <LicenseForm
                model={{
                  id: model.id,
                  license: model.license,
                  licenseName: model.license_name ?? "",
                  licenseUrl: model.license_url ?? "",
                  attributionText: model.attribution_text ?? "",
                  hasThirdPartyIp: model.has_third_party_ip,
                }}
              />
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
