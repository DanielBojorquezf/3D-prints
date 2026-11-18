import { Suspense } from "react";

import { LeadQuote } from "@/components/admin/leads/lead-quote";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { requireRole, staffRoleList } from "@/lib/auth";
import { loadCalibration } from "@/lib/lab/quote";
import { getPricingSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

import { updateLeadStatus } from "./actions";

const statusLabels = { new: "Nueva", quoted: "Cotizada", won: "Ganada", lost: "Perdida" } as const;
const when = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function LeadsPage() {
  const user = await requireRole(staffRoleList);
  const canEdit = user.role === "owner" || user.role === "admin" || user.role === "ventas";
  const supabase = await createClient();
  const { data: leads, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(`No se pudieron leer las solicitudes: ${error.message}`);
  const pricing = await getPricingSettings(supabase);
  const calibration = await loadCalibration(supabase, pricing);

  const attachments = new Map(
    await Promise.all(
      (leads ?? [])
        .filter((lead) => lead.attachment_path)
        .map(async (lead) => {
          const { data } = await supabase.storage.from("leads").createSignedUrl(lead.attachment_path ?? "", 60 * 30);
          return [lead.id, data?.signedUrl ?? null] as const;
        }),
    ),
  );

  return (
    <>
      <PageHeader
        title="Solicitudes de pedidos especiales"
        description="Lo que llega del formulario de la tienda. Los archivos se abren con un enlace que vence en 30 minutos."
      />
      {(leads ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no llegan solicitudes.</p>
      ) : (
        <ul className="flex max-w-4xl flex-col gap-3">
          {(leads ?? []).map((lead) => {
            const status = lead.status as keyof typeof statusLabels;
            const attachment = attachments.get(lead.id);
            return (
              <li key={lead.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{lead.contact}</p>
                    <p className="text-xs text-muted-foreground">{when.format(new Date(lead.created_at))}</p>
                  </div>
                  <Badge variant={status === "new" ? "warning" : status === "won" ? "success" : "outline"}>
                    {statusLabels[status]}
                  </Badge>
                </div>
                <p className="mt-3 text-sm whitespace-pre-wrap">{lead.description}</p>
                {lead.attachment_path ? (
                  <div className="mt-3">
                    <Suspense fallback={<p className="text-xs text-muted-foreground">Calculando cotización instantánea…</p>}>
                      <LeadQuote path={lead.attachment_path} pricing={pricing} calibration={calibration} />
                    </Suspense>
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  {attachment ? (
                    <a href={attachment} target="_blank" rel="noopener noreferrer" className="text-sm underline">
                      Descargar archivo adjunto
                    </a>
                  ) : (
                    <span className="text-sm text-muted-foreground">Sin archivo</span>
                  )}
                  {canEdit ? (
                    <form action={updateLeadStatus} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={lead.id} />
                      <NativeSelect name="status" defaultValue={status} className="w-36" aria-label="Estado de la solicitud">
                        {Object.entries(statusLabels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </NativeSelect>
                      <Button type="submit" variant="outline" size="sm">
                        Cambiar estado
                      </Button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
