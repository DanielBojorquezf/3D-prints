import Link from "next/link";
import { notFound } from "next/navigation";

import { ManifestEditor } from "@/components/admin/lab/manifest-editor";
import { Card, PageHeader } from "@/components/admin/ui/form-controls";
import { labRoles, requireRole } from "@/lib/auth";
import { fallbackMeshManifest, loadModelState } from "@/lib/lab/state";
import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Nombres de objetos que reportó el análisis de malla (si el worker los guardó en el resultado del job). */
function partsFromResult(result: unknown): string[] {
  if (!result || typeof result !== "object") return [];
  const parts = (result as { parts?: unknown }).parts;
  if (!Array.isArray(parts)) return [];
  return parts
    .map((part) => (typeof part === "string" ? part : part && typeof part === "object" ? String((part as { id?: unknown; name?: unknown }).id ?? (part as { name?: unknown }).name ?? "") : ""))
    .map((name) =>
      name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, "_")
        .replace(/^[^a-z]+/, "")
        .slice(0, 40),
    )
    .filter((name, index, all) => name && all.indexOf(name) === index)
    .slice(0, 32);
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function TemplatePage({ params, searchParams }: PageProps<"/admin/lab/[id]/plantilla">) {
  await requireRole(labRoles);
  const { id } = await params;
  const query = await searchParams;
  if (!uuid.test(id)) notFound();
  const versionId = typeof query.v === "string" && uuid.test(query.v) ? query.v : null;

  const supabase = await createClient();
  const state = await loadModelState(supabase, id, versionId);
  if (!state) notFound();

  const { data: analysis } = await supabase
    .from("jobs")
    .select("result")
    .eq("model_version_id", state.version.id)
    .in("type", ["analyze_mesh", "generate_parametric"])
    .eq("status", "done")
    .order("created_at", { ascending: false })
    .limit(1);

  const initial =
    state.manifest ??
    (state.model.source_type === "parametric"
      ? { ...fallbackMeshManifest(), kind: "parametric" as const, generator: "printlab.generador", allowed_operations: undefined }
      : fallbackMeshManifest());

  return (
    <>
      <PageHeader
        title={`Plantillizar ${state.model.name}`}
        description={
          <>
            Basado en v{state.version.version}. Guardar crea una versión nueva; las anteriores no cambian.{" "}
            <Link href={`/admin/lab/${id}?v=${state.version.id}`} className="underline">
              Volver al modelo
            </Link>
          </>
        }
      />
      <Card>
        <ManifestEditor modelId={id} versionId={state.version.id} initial={initial} detectedParts={partsFromResult(analysis?.[0]?.result)} />
      </Card>
    </>
  );
}
