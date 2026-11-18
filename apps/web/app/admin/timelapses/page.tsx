import { TimelapseUpload } from "@/components/admin/timelapse/timelapse-upload";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, PageHeader } from "@/components/admin/ui/form-controls";
import { requireRole, staffRoleList } from "@/lib/auth";
import { imageUrl } from "@/lib/store/data";
import { createAdminClient } from "@/lib/supabase/admin";

import { deleteTimelapse } from "./actions";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function TimelapsesPage() {
  await requireRole(staffRoleList);
  // Lab también sube time-lapses y no tiene lectura de productos por RLS; aquí solo se listan nombres.
  const admin = createAdminClient();
  const [{ data: products }, { data: videos }, printJobs] = await Promise.all([
    admin.from("products").select("id, name").is("archived_at", null).order("name"),
    admin
      .from("product_images")
      .select("id, storage_path, alt, created_at, order_id, products ( name )")
      .eq("kind", "timelapse")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("print_jobs")
      .select("id, title, order_id, status")
      .in("status", ["printing", "done"])
      .order("updated_at", { ascending: false })
      .limit(30)
      .then((result) => (result.error ? [] : (result.data ?? []))),
  ]);

  return (
    <>
      <PageHeader
        title="Time-lapses"
        description="Sube el video que graba la impresora y lígalo al producto (y a la impresión o pedido). Se muestra en la página del producto y sirve para redes."
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-4 sm:grid-cols-2">
          {(videos ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aún no hay time-lapses. Sube el primero con el formulario.
            </p>
          ) : null}
          {(videos ?? []).map((video) => (
            <Card key={video.id} className="flex flex-col gap-2">
              <video
                src={imageUrl(video.storage_path)}
                controls
                muted
                playsInline
                preload="metadata"
                className="w-full rounded-lg"
              />
              <p className="text-sm font-medium">
                {(video.products as { name: string } | null)?.name ?? "Producto"}
              </p>
              <p className="text-xs text-muted-foreground">{video.alt}</p>
              <form action={deleteTimelapse}>
                <input type="hidden" name="id" value={video.id} />
                <Button type="submit" variant="outline" size="sm">
                  Quitar time-lapse
                </Button>
              </form>
            </Card>
          ))}
        </div>
        <Card>
          <CardTitle>Subir time-lapse</CardTitle>
          <div className="mt-4">
            <TimelapseUpload
              products={(products ?? []).map((product) => ({
                id: product.id,
                label: product.name,
              }))}
              printJobs={printJobs.map((job) => ({
                id: job.id,
                label: job.title || job.id.slice(0, 8),
                orderId: job.order_id,
              }))}
            />
          </div>
        </Card>
      </div>
    </>
  );
}
