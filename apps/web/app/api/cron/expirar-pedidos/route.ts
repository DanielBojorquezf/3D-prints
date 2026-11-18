import { timingSafeEqual } from "node:crypto";

import { after, type NextRequest } from "next/server";

import { notifyOrderEvent } from "@/lib/notifications";
import { createAdminClient } from "@/lib/supabase/admin";

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || header.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

/**
 * Vence pedidos OXXO/SPEI/manuales sin pagar y libera su stock. Vercel Cron lo llama cada hora con
 * `Authorization: Bearer $CRON_SECRET` (ver vercel.json); también sirve pg_cron + pg_net.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return Response.json({ error: "No autorizado." }, { status: 401 });

  const admin = createAdminClient();
  const { data: due, error } = await admin
    .from("orders")
    .select("id, number")
    .eq("status", "pending_payment")
    .lt("expires_at", new Date().toISOString())
    .limit(200);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const expired: string[] = [];
  const failed: { number: string; error: string }[] = [];
  for (const order of due ?? []) {
    const { error: transitionError } = await admin.rpc("transition_order", {
      p_order_id: order.id,
      p_to: "expired",
      p_note: "Venció el plazo de pago.",
    });
    if (transitionError) failed.push({ number: order.number, error: transitionError.message });
    else expired.push(order.id);
  }

  after(async () => {
    for (const id of expired) await notifyOrderEvent(id, "expired");
  });
  return Response.json({ expired: expired.length, failed });
}
