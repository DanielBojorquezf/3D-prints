import { formatPesos } from "@impresiones/shared";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ModelViewer, type ViewerSource } from "@/components/admin/lab/viewer/model-viewer";
import { Card, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { labRoles, requireRole } from "@/lib/auth";
import { signModelPaths } from "@/lib/lab/data";
import { loadModelState, type ModelState } from "@/lib/lab/state";
import { computeCost } from "@/lib/pricing";
import { getPricingSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State = NonNullable<ModelState>;

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function ComparePage({ params, searchParams }: PageProps<"/admin/lab/[id]/comparar">) {
  await requireRole(labRoles);
  const { id } = await params;
  const query = await searchParams;
  const a = typeof query.a === "string" && uuid.test(query.a) ? query.a : null;
  const b = typeof query.b === "string" && uuid.test(query.b) ? query.b : null;
  if (!uuid.test(id) || !a || !b) notFound();

  const supabase = await createClient();
  const [left, right, pricing] = await Promise.all([loadModelState(supabase, id, a), loadModelState(supabase, id, b), getPricingSettings(supabase)]);
  if (!left || !right || left.version.id !== a || right.version.id !== b) notFound();
  const [older, newer] = left.version.version <= right.version.version ? [left, right] : [right, left];

  const signed = await signModelPaths(
    supabase,
    [older, newer].flatMap((state) => [state.version.preview_glb_path, state.version.output_3mf_path, state.version.source_path]),
  );
  const source = (state: State): ViewerSource => {
    const { preview_glb_path: glb, output_3mf_path: tmf, source_path: src } = state.version;
    if (glb && signed.get(glb)) return { url: signed.get(glb)!, format: "glb" };
    if (tmf && signed.get(tmf)) return { url: signed.get(tmf)!, format: "3mf" };
    if (src && /\.stl$/i.test(src) && signed.get(src)) return { url: signed.get(src)!, format: "stl" };
    return null;
  };
  const colors = (state: State) =>
    Object.fromEntries(Object.entries(state.filamentMap).map(([part, filamentId]) => [part, state.filaments.find((item) => item.id === filamentId)?.hex ?? "#B8C2CC"]));

  const summary = (state: State) => {
    const slice = state.slice;
    const cost = slice
      ? computeCost(
          {
            slots: slice.slots.map((slot) => ({
              slot: slot.slot,
              modelGrams: slot.modelGrams,
              purgeGrams: slot.purgeGrams,
              costPerKgCents: state.filaments.find((item) => item.id === slot.filamentId)?.costPerKgCents ?? pricing.default_filament_cost_per_kg_cents,
            })),
            printSeconds: slice.print_seconds,
            licenseCentsPerUnit: state.model.license_cost_cents,
          },
          pricing,
        )
      : null;
    return [
      ["Medidas", state.bbox ? `${state.bbox.x.toFixed(1)} × ${state.bbox.y.toFixed(1)} × ${state.bbox.z.toFixed(1)} mm` : "—"],
      ["Manifold", state.version.is_manifold === null ? "—" : state.version.is_manifold ? "Sí" : "No"],
      ["Filamento total", cost ? `${cost.grams.total.toFixed(1)} g` : "Sin rebanar"],
      ["Purga", cost ? `${cost.grams.purge.toFixed(1)} g` : "—"],
      ["Tiempo", slice ? `${Math.round(slice.print_seconds / 60)} min` : "—"],
      ["Costo", cost ? formatPesos(cost.costCents) : "—"],
      ...Object.entries(state.params).map(([key, value]) => [state.manifest?.params[key]?.label ?? key, String(value)]),
      ...Object.entries(state.filamentMap).map(([part, filamentId]) => [
        `Color de ${state.manifest?.parts.find((item) => item.id === part)?.label ?? part}`,
        state.filaments.find((item) => item.id === filamentId)?.name ?? "—",
      ]),
    ] as [string, string][];
  };

  const rowsOld = summary(older);
  const rowsNew = new Map(summary(newer));
  const labels = [...new Set([...rowsOld.map(([label]) => label), ...rowsNew.keys()])];
  const oldMap = new Map(rowsOld);

  return (
    <>
      <PageHeader
        title={`Comparar v${older.version.version} y v${newer.version.version}`}
        description={
          <Link href={`/admin/lab/${id}?v=${newer.version.id}`} className="underline">
            Volver al modelo
          </Link>
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {[older, newer].map((state) => (
          <Card key={state.version.id}>
            <CardTitle className="mb-1">v{state.version.version}</CardTitle>
            <p className="mb-3 text-sm text-muted-foreground">{state.version.change_summary || "Versión inicial."}</p>
            <ModelViewer source={source(state)} partColors={colors(state)} label={`Vista 3D de la versión ${state.version.version}`} />
          </Card>
        ))}
      </div>
      <Card className="mt-4">
        <CardTitle className="mb-3">Diferencias</CardTitle>
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">Dato</th>
              <th className="py-1 font-medium">v{older.version.version}</th>
              <th className="py-1 font-medium">v{newer.version.version}</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((label) => {
              const before = oldMap.get(label) ?? "—";
              const after = rowsNew.get(label) ?? "—";
              return (
                <tr key={label} className={`border-t ${before !== after ? "bg-amber-50" : ""}`}>
                  <td className="py-1.5 pr-2">{label}</td>
                  <td className="py-1.5 pr-2">{before}</td>
                  <td className={`py-1.5 ${before !== after ? "font-medium" : ""}`}>{after}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}
