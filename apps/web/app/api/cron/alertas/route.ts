import { timingSafeEqual } from "node:crypto";

import { planAlerts, type ScanInput } from "@/lib/notifications/alert-rules";
import { sendInternalAlert } from "@/lib/notifications/internal";
import { createAdminClient } from "@/lib/supabase/admin";

/** Vercel Cron manda `Authorization: Bearer $CRON_SECRET`. Desde otro cron, manda el mismo encabezado. */
function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type Admin = ReturnType<typeof createAdminClient>;

/** Lee una fuente; si la tabla todavía no existe (otra fase), la omite y lo reporta. */
async function read<T>(
  name: string,
  skipped: string[],
  query: () => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const { data, error } = await query();
  if (error) {
    skipped.push(`${name}: ${error.message}`);
    return [];
  }
  return data ?? [];
}

async function scan(admin: Admin, since: string, skipped: string[]): Promise<ScanInput> {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(
    new Date(),
  );

  const [paidOrders, overCostOrders, stockItems, filaments, spools, failedJobs, failedPrints] =
    await Promise.all([
      read("orders pagados", skipped, () =>
        admin.from("orders").select("id, number, total_cents").gte("paid_at", since).limit(200),
      ),
      read("orders con sobrecosto", skipped, () =>
        admin
          .from("orders")
          .select("id, number, review_reason")
          .eq("needs_review", true)
          .limit(200),
      ),
      read("stock_items", skipped, () =>
        admin
          .from("stock_items")
          .select("id, label, qty_on_hand, qty_reserved, min_qty")
          .gt("min_qty", 0)
          .limit(1000),
      ),
      read("filaments", skipped, () =>
        admin
          .from("filaments")
          .select("id, color_name, material, min_grams")
          .is("archived_at", null)
          .limit(500),
      ),
      read("spools", skipped, () =>
        admin.from("spools").select("filament_id, remaining_g").neq("status", "empty").limit(2000),
      ),
      read("jobs", skipped, () =>
        admin
          .from("jobs")
          .select("id, type, error")
          .eq("status", "failed")
          .gte("updated_at", since)
          .limit(200),
      ),
      read("print_jobs", skipped, () =>
        admin
          .from("print_jobs")
          .select("id, title, failure_reason")
          .eq("status", "failed")
          .gte("updated_at", since)
          .limit(200),
      ),
    ]);

  const gramsByFilament = new Map<string, number>();
  for (const spool of spools) {
    gramsByFilament.set(
      spool.filament_id,
      (gramsByFilament.get(spool.filament_id) ?? 0) + Number(spool.remaining_g),
    );
  }

  return {
    day,
    paidOrders,
    overCostOrders,
    stockItems,
    filaments: filaments.map((filament) => ({
      id: filament.id,
      color_name: filament.color_name,
      material: String(filament.material),
      min_grams: Number(filament.min_grams),
      remaining_g: gramsByFilament.get(filament.id) ?? 0,
    })),
    failedJobs: failedJobs.map((job) => ({ id: job.id, type: String(job.type), error: job.error })),
    failedPrints,
  };
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return Response.json(
      { error: "Configura CRON_SECRET para activar las alertas internas." },
      { status: 503 },
    );
  }
  if (!authorized(request)) return Response.json({ error: "No autorizado." }, { status: 401 });

  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const skipped: string[] = [];
  const alerts = planAlerts(await scan(admin, since, skipped));

  const results: Record<string, number> = { sent: 0, skipped: 0, duplicate: 0 };
  for (const alert of alerts) {
    results[await sendInternalAlert(alert)] += 1;
  }

  // Los buckets de rate limit viejos ya están llenos; borrarlos mantiene la tabla chica.
  await admin.from("rate_limits").delete().lt("updated_at", since);

  return Response.json({ alerts: alerts.length, ...results, skipped });
}
