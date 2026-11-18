import { CopyButton } from "@/components/admin/export/copy-button";
import { Button } from "@/components/admin/ui/button";
import { Card, PageHeader, Textarea } from "@/components/admin/ui/form-controls";
import { catalogRoles, requireRole } from "@/lib/auth";
import { getExportProducts } from "@/lib/export/data";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function ExportPage() {
  await requireRole(catalogRoles);
  const products = await getExportProducts();

  return (
    <>
      <PageHeader
        title="Exportar a Mercado Libre y Marketplace"
        description="Textos y fotos listos para copiar al publicar a mano. Solo aparecen productos activos, que ya pasaron la revisión de licencias."
        actions={
          <Button asChild variant="outline">
            <a href="/admin/exportar/csv" download>
              Descargar CSV
            </a>
          </Button>
        }
      />
      {products.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No hay productos activos. Publica uno en Productos para exportarlo.
        </p>
      ) : null}
      <div className="grid gap-4">
        {products.map(({ listing, name, variantName }) => (
          <Card key={listing.sku} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-base font-semibold">{name}</h2>
                <p className="text-xs text-muted-foreground">
                  {variantName} · {listing.sku} · ${listing.priceMxn} MXN
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium">
                  Título Mercado Libre ({listing.title.length}/60)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm">{listing.title}</p>
                  <CopyButton text={listing.title} label="Copiar título" />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium">Título Marketplace</p>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm">{listing.marketplaceTitle}</p>
                  <CopyButton text={listing.marketplaceTitle} label="Copiar título" />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium">Fotos ({listing.photos.length})</p>
                {listing.photos.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Sin fotos. Agrega al menos una en Productos.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {listing.photos.map((photo, index) => (
                      <a
                        key={photo}
                        href={photo}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs underline"
                      >
                        Foto {index + 1}
                      </a>
                    ))}
                    <CopyButton text={listing.photos.join("\n")} label="Copiar enlaces" />
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Textarea
                readOnly
                value={listing.description}
                rows={9}
                aria-label={`Descripción de ${name}`}
              />
              <CopyButton text={listing.description} label="Copiar descripción" />
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
