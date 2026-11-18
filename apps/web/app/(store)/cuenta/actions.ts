"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AccountState = { ok: boolean; message: string };

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Escribe tu nombre.").max(120),
  phone: z
    .string()
    .trim()
    .regex(
      /^(\+?\d[\d\s-]{8,18})?$/,
      "Escribe un teléfono de 10 dígitos, por ejemplo 55 1234 5678.",
    ),
});

export async function updateOwnProfile(
  _prev: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone"),
  });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone || null })
    .eq("id", user.id);
  if (error) return { ok: false, message: `No se guardaron tus datos: ${error.message}` };
  revalidatePath("/cuenta");
  return { ok: true, message: "Datos guardados." };
}

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40),
  street: z.string().trim().min(2, "Escribe la calle."),
  extNumber: z.string().trim().min(1, "Escribe el número exterior."),
  intNumber: z.string().trim().max(20),
  neighborhood: z.string().trim().min(2, "Escribe la colonia."),
  city: z.string().trim().min(2, "Escribe el municipio o alcaldía."),
  state: z.string().trim().min(2, "Escribe el estado."),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}$/, "El código postal tiene 5 dígitos."),
  references: z.string().trim().max(200),
});

export async function addAddress(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const parsed = addressSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa la dirección." };

  const supabase = await createClient();
  const { count } = await supabase
    .from("addresses")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", user.id);
  const { error } = await supabase.from("addresses").insert({
    profile_id: user.id,
    label: parsed.data.label,
    street: parsed.data.street,
    ext_number: parsed.data.extNumber,
    int_number: parsed.data.intNumber || null,
    neighborhood: parsed.data.neighborhood,
    city: parsed.data.city,
    state: parsed.data.state,
    zip: parsed.data.zip,
    references: parsed.data.references || null,
    is_default: (count ?? 0) === 0,
  });
  if (error) return { ok: false, message: `No se guardó la dirección: ${error.message}` };
  revalidatePath("/cuenta");
  return { ok: true, message: "Dirección guardada." };
}

export async function deleteOwnAccount(
  _prev: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  if (user.role && user.role !== "cliente") {
    return {
      ok: false,
      message:
        "Las cuentas del equipo no se borran aquí. Pide a un owner o admin que la desactive.",
    };
  }
  const typed = String(formData.get("confirmacion") ?? "")
    .trim()
    .toLowerCase();
  if (!user.email || typed !== user.email.toLowerCase()) {
    return {
      ok: false,
      message: `Escribe tu correo (${user.email}) para confirmar que quieres borrar la cuenta.`,
    };
  }

  const admin = createAdminClient();
  const { data: activity } = await admin.rpc("user_activity", { target: user.id });
  const orders = Number((activity as Record<string, number> | null)?.orders ?? 0);

  const { error } = await admin.rpc("anonymize_account", { target: user.id });
  if (error) return { ok: false, message: `No se borró la cuenta: ${error.message}` };

  // Sin pedidos se borra el usuario de Auth; con pedidos se conserva anónimo y bloqueado para no romper el historial.
  const deleted =
    orders === 0
      ? await admin.auth.admin.deleteUser(user.id)
      : { error: new Error("tiene pedidos") };
  if (deleted.error) {
    const { error: banError } = await admin.auth.admin.updateUserById(user.id, {
      email: `borrada-${user.id}@cuentas.invalid`,
      user_metadata: { full_name: null },
      ban_duration: "876000h",
    });
    if (banError)
      return {
        ok: false,
        message: `Se borraron tus datos, pero no el acceso: ${banError.message}. Escríbenos.`,
      };
    await admin.rpc("force_sign_out", { target: user.id });
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login?aviso=cuenta-borrada");
}

export async function deleteAddress(formData: FormData) {
  const id = z.string().uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("addresses").delete().eq("id", id);
  revalidatePath("/cuenta");
}
