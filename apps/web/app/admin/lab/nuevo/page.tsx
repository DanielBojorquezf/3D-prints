import { parseStoredManifest } from "@impresiones/shared";
import Link from "next/link";

import { NewModelForm } from "@/components/admin/lab/new-model-form";
import { PageHeader } from "@/components/admin/ui/form-controls";
import { labRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function NewModelPage() {
  await requireRole(labRoles);
  const supabase = await createClient();
  const { data } = await supabase
    .from("model_versions")
    .select("id, version, manifest, models!inner ( name, source_type, archived_at )")
    .eq("models.source_type", "parametric")
    .is("models.archived_at", null)
    .order("version", { ascending: false });

  const seen = new Set<string>();
  const templates = (data ?? []).flatMap((row) => {
    const { manifest } = parseStoredManifest(row.manifest);
    if (!manifest?.generator || seen.has(manifest.generator)) return [];
    seen.add(manifest.generator);
    return [{ versionId: row.id, name: row.models.name, generator: manifest.generator }];
  });

  return (
    <>
      <PageHeader
        title="Agregar modelo"
        description={
          <>
            Sube un archivo para analizarlo o crea uno con un generador paramétrico.{" "}
            <Link href="/admin/lab" className="underline">
              Volver a la biblioteca
            </Link>
          </>
        }
      />
      <NewModelForm templates={templates} />
    </>
  );
}
