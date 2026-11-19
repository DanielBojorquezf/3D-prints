import { licenseLabels } from "@impresiones/shared";
import Link from "next/link";

import { licenseVariant, sourceLabel } from "@/components/admin/lab/license";
import { ModelCover } from "@/components/admin/lab/model-cover";
import { Badge } from "@/components/admin/ui/badge";
import { catalogPhoto, coverLabel, isCustomizable, pickCover } from "@/lib/lab/covers";
import { editableSummary } from "@/lib/lab/editable";
import { Button } from "@/components/admin/ui/button";
import { NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { labRoles, requireRole } from "@/lib/auth";
import { signModelPaths } from "@/lib/lab/data";
import { createClient } from "@/lib/supabase/server";

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function LabLibraryPage({ searchParams }: PageProps<"/admin/lab">) {
  await requireRole(labRoles);
  const params = await searchParams;
  const q = one(params.q)?.trim().replace(/[,()%]/g, " ") ?? "";
  const source = one(params.origen) ?? "";
  const sellable = one(params.venta) ?? "";
  const tag = one(params.etiqueta)?.trim() ?? "";
  const state = one(params.estado) ?? "";

  const supabase = await createClient();
  let query = supabase
    .from("models")
    .select(
      "id, name, slug, source_type, license, license_name, author, source_url, thumbnail_url, has_third_party_ip, tags, model_versions ( id, version, manifest, render_png_path, preview_glb_path, output_3mf_path, source_path, variants ( id, customizable, products ( id, name, status, product_images ( storage_path, sort ) ) ) )",
    )
    .is("archived_at", null)
    .order("source_type")
    .order("name");
  if (q) query = query.or(`name.ilike.%${q}%,author.ilike.%${q}%`);
  if (tag) query = query.contains("tags", [tag]);
  if (source === "propios") query = query.eq("source_type", "parametric");
  if (source === "makerworld") query = query.ilike("source_url", "%makerworld.com%");
  if (source === "subidos") query = query.neq("source_type", "parametric").not("source_url", "ilike", "%makerworld.com%");
  const [{ data: models, error }, { data: tagRows }] = await Promise.all([
    query,
    supabase.from("models").select("tags").is("archived_at", null),
  ]);
  if (error) throw new Error(`No se pudo leer la biblioteca: ${error.message}`);
  const allTags = [...new Set((tagRows ?? []).flatMap((row) => row.tags))].sort((a, b) => a.localeCompare(b, "es"));

  const latest = (model: NonNullable<typeof models>[number]) =>
    [...model.model_versions].sort((a, b) => b.version - a.version)[0];
  const rows = (models ?? []).filter((model) => {
    const blocked = model.has_third_party_ip || model.license === "nc" || model.license === "unknown";
    if (sellable === "si" && blocked) return false;
    if (sellable === "no" && !blocked) return false;
    const linked = model.model_versions.some((version) => version.variants.length > 0);
    if (state === "con-producto" && !linked) return false;
    if (state === "sin-producto" && linked) return false;
    const manifest = latest(model)?.manifest;
    const templated = Boolean(manifest && typeof manifest === "object" && Object.keys(manifest).length > 0);
    if (state === "sin-plantillizar" && templated) return false;
    return true;
  });
  const renders = await signModelPaths(
    supabase,
    rows.map((model) => latest(model)?.render_png_path),
  );

  return (
    <>
      <PageHeader
        title="Biblioteca de modelos"
        description="La miniatura es una foto o un video del autor, o la foto de catálogo. No es la vista de Bambu Studio: esa solo aparece cuando el archivo 3D está en el taller. Debajo de cada modelo está lo que su manifiesto deja cambiar."
        actions={
          <Button asChild>
            <Link href="/admin/lab/nuevo">Agregar modelo</Link>
          </Button>
        }
      />

      <form className="mb-4 flex flex-wrap items-end gap-2" action="/admin/lab">
        <Input name="q" defaultValue={q} placeholder="Buscar por nombre o autor" className="w-60 bg-card" aria-label="Buscar" />
        <NativeSelect name="origen" defaultValue={source} className="w-44" aria-label="Origen">
          <option value="">Todos los orígenes</option>
          <option value="propios">Paramétricos propios</option>
          <option value="makerworld">MakerWorld</option>
          <option value="subidos">Subidos</option>
        </NativeSelect>
        <NativeSelect name="venta" defaultValue={sellable} className="w-44" aria-label="Venta">
          <option value="">Vendibles y bloqueados</option>
          <option value="si">Solo vendibles</option>
          <option value="no">Solo bloqueados</option>
        </NativeSelect>
        <NativeSelect name="estado" defaultValue={state} className="w-44" aria-label="Estado">
          <option value="">Con y sin producto</option>
          <option value="con-producto">Con producto ligado</option>
          <option value="sin-producto">Sin producto ligado</option>
          <option value="sin-plantillizar">Sin plantillizar</option>
        </NativeSelect>
        <NativeSelect name="etiqueta" defaultValue={tag} className="w-40" aria-label="Etiqueta">
          <option value="">Todas las etiquetas</option>
          {allTags.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>

      <p className="mb-3 text-sm text-muted-foreground">{rows.length} modelos</p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {rows.map((model) => {
          const products = new Map(
            model.model_versions.flatMap((version) =>
              version.variants.flatMap((variant) => (variant.products ? [[variant.products.id, variant.products] as const] : [])),
            ),
          );
          const current = latest(model);
          const renderPath = current?.render_png_path;
          const cover = pickCover({
            catalog: catalogPhoto(model.model_versions),
            renderUrl: renderPath ? (renders.get(renderPath) ?? null) : null,
            authorUrl: model.thumbnail_url,
          });
          const customizable = isCustomizable(
            current?.manifest,
            model.model_versions.flatMap((version) => version.variants),
          );
          const hasMesh = Boolean(current?.preview_glb_path || current?.output_3mf_path || current?.source_path);
          return (
            <li key={model.id} className="flex flex-col overflow-hidden rounded-xl border bg-card">
              <Link href={`/admin/lab/${model.id}`} className="relative block aspect-[4/3] overflow-hidden bg-muted">
                {cover ? (
                  <ModelCover src={cover.url} label={`${coverLabel[cover.kind]}${hasMesh ? "" : " · sin archivo 3D"}`} />
                ) : (
                  <span className="flex size-full items-center justify-center p-4 text-center text-sm text-muted-foreground">
                    Sin foto ni archivo 3D
                  </span>
                )}
              </Link>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <Link href={`/admin/lab/${model.id}`} className="font-medium leading-snug hover:underline">
                  {model.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {model.author ? `${model.author} · ` : ""}
                  {sourceLabel(model.source_type, model.source_url)}
                </p>
                <p className="text-xs leading-snug text-muted-foreground">{editableSummary(current?.manifest)}</p>
                <div className="flex flex-wrap gap-1">
                  <Badge variant={licenseVariant(model.license, model.has_third_party_ip)}>
                    {model.license_name ?? licenseLabels[model.license]}
                  </Badge>
                  {customizable ? <Badge variant="success">Personalizable</Badge> : null}
                  {model.has_third_party_ip ? <Badge variant="destructive">Marca o personaje de terceros</Badge> : null}
                  {model.model_versions.length > 0 ? (
                    <Badge variant="outline">v{Math.max(...model.model_versions.map((version) => version.version))}</Badge>
                  ) : null}
                </div>
                {products.size > 0 ? (
                  <p className="mt-auto text-xs text-muted-foreground">
                    En {products.size === 1 ? "1 producto" : `${products.size} productos`}:{" "}
                    {[...products.values()].map((product, index) => (
                      <span key={product.id}>
                        {index > 0 ? ", " : ""}
                        <Link href={`/admin/productos/${product.id}`} className="underline">
                          {product.name}
                        </Link>
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
