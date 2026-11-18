import { contentSchemas, type ContentBlocks, type ContentSection } from "@impresiones/shared";
import Link from "next/link";

import { ContentEditor, type SectionRow } from "@/components/admin/content/content-editor";
import { PageHeader } from "@/components/admin/ui/form-controls";
import { catalogRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function ContentPage() {
  await requireRole(catalogRoles);
  const supabase = await createClient();
  const [{ data: rows, error }, { data: products }, { data: collections }] = await Promise.all([
    supabase.from("site_content").select("*").order("sort"),
    supabase.from("products").select("slug, name, status").order("name"),
    supabase.from("collections").select("slug, name").order("priority", { ascending: false }),
  ]);
  if (error) throw new Error(`No se pudo leer el contenido: ${error.message}`);

  const sections: SectionRow[] = (rows ?? []).flatMap((row) => {
    if (!(row.section in contentSchemas)) return [];
    const section = row.section as ContentSection;
    const parsed = contentSchemas[section].safeParse(row.draft);
    return [
      {
        section,
        draft: (parsed.success ? parsed.data : row.draft) as ContentBlocks[typeof section],
        isVisible: row.is_visible,
        hasUnpublished: JSON.stringify(row.draft) !== JSON.stringify(row.published),
        publishedAt: row.published_at,
      },
    ];
  });

  return (
    <>
      <PageHeader
        title="Contenido de la landing"
        description={
          <>
            Edita cada sección, guarda un borrador y publícala cuando esté lista. La tienda se actualiza al publicar.{" "}
            <Link href="/" className="underline" target="_blank">
              Abrir la tienda
            </Link>
          </>
        }
      />
      <div className="mb-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-lg border bg-card p-4 text-sm">
        <p className="flex-1">
          La vista previa abre la tienda con los borradores guardados, sin publicarlos. Solo la ve tu sesión.
        </p>
        {/* Enlace normal, sin prefetch: activar el modo borrador no debe ocurrir al pasar el cursor. */}
        <a
          href="/admin/contenido/vista-previa"
          target="_blank"
          rel="noopener"
          className="inline-flex h-9 items-center rounded-md bg-primary px-4 font-medium text-primary-foreground"
        >
          Vista previa
        </a>
      </div>
      <div className="flex max-w-3xl flex-col gap-4">
        {sections.map((row, index) => (
          <ContentEditor
            key={row.section}
            row={row}
            first={index === 0}
            last={index === sections.length - 1}
            productOptions={(products ?? []).map((product) => ({
              value: product.slug,
              label: product.status === "active" ? product.name : `${product.name} (no publicado)`,
            }))}
            collectionOptions={(collections ?? []).map((collection) => ({ value: collection.slug, label: collection.name }))}
          />
        ))}
      </div>
    </>
  );
}
