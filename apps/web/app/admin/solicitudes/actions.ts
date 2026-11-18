"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { catalogRoles, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  id: z.string().uuid(),
  status: z.enum(["new", "quoted", "won", "lost"]),
});

export async function updateLeadStatus(formData: FormData) {
  await requireRole(catalogRoles);
  const parsed = schema.parse({ id: formData.get("id"), status: formData.get("status") });
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({ status: parsed.status }).eq("id", parsed.id);
  if (error) throw new Error(`No se cambió el estado: ${error.message}`);
  revalidatePath("/admin/solicitudes");
}
