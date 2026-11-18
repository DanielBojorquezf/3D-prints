"use server";

import { inviteSchema, userRoles } from "@impresiones/shared";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { managerRoles, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type UserActionState = { ok: boolean; message: string };

async function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  return `${list.get("x-forwarded-proto") ?? "http"}://${host}`;
}

export async function inviteUser(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requireRole(managerRoles);
  const parsed = inviteSchema.safeParse({
    email: formData.get("email"),
    fullName: formData.get("fullName") ?? "",
    role: formData.get("role"),
  });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  if (parsed.data.role === "owner" && actor.role !== "owner") {
    return { ok: false, message: "Solo un owner puede invitar a otro owner." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
    data: { full_name: parsed.data.fullName },
    redirectTo: `${await siteOrigin()}/auth/callback?siguiente=/restablecer`,
  });
  if (error || !data.user) {
    if (error?.code === "email_exists")
      return { ok: false, message: "Ese correo ya tiene cuenta. Cambia su rol en la lista." };
    return { ok: false, message: `No se envió la invitación: ${error?.message ?? "sin usuario"}` };
  }

  // El rol se asigna con la sesión de quien invita: las reglas de la base deciden si puede darlo.
  const supabase = await createClient();
  const { error: roleError } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role, full_name: parsed.data.fullName || null })
    .eq("id", data.user.id);
  if (roleError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return {
      ok: false,
      message: `No se asignó el rol, la invitación se canceló: ${roleError.message}`,
    };
  }

  revalidatePath("/admin/usuarios");
  return {
    ok: true,
    message: `Invitación enviada a ${parsed.data.email}. Al aceptarla elige su contraseña.`,
  };
}

const roleSchema = z.object({ id: z.string().uuid(), role: z.enum(userRoles) });

export async function changeRole(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requireRole(managerRoles);
  const parsed = roleSchema.safeParse({ id: formData.get("id"), role: formData.get("role") });
  if (!parsed.success) return { ok: false, message: "Elige un rol válido." };
  if (parsed.data.id === actor.id)
    return {
      ok: false,
      message: "No puedes cambiar tu propio rol. Pide a otro owner que lo haga.",
    };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, message: error.message };

  // El rol viaja en el JWT: cerrar sus sesiones obliga a tomar el nuevo al volver a entrar.
  await createAdminClient().rpc("force_sign_out", { target: parsed.data.id });
  revalidatePath("/admin/usuarios");
  return { ok: true, message: "Rol guardado. La persona debe volver a entrar para usarlo." };
}

const activeSchema = z.object({ id: z.string().uuid(), active: z.enum(["true", "false"]) });

export async function setUserActive(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requireRole(managerRoles);
  const parsed = activeSchema.safeParse({ id: formData.get("id"), active: formData.get("active") });
  if (!parsed.success) return { ok: false, message: "Petición inválida." };
  if (parsed.data.id === actor.id)
    return { ok: false, message: "No puedes desactivar tu propia cuenta." };
  const active = parsed.data.active === "true";

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: active })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, message: error.message };

  const { error: banError } = await createAdminClient().auth.admin.updateUserById(parsed.data.id, {
    ban_duration: active ? "none" : "876000h",
  });
  if (banError)
    return { ok: false, message: `El perfil cambió, pero no el acceso: ${banError.message}` };
  if (!active) await createAdminClient().rpc("force_sign_out", { target: parsed.data.id });

  revalidatePath("/admin/usuarios");
  return {
    ok: true,
    message: active ? "Cuenta reactivada." : "Cuenta desactivada. Ya no puede entrar.",
  };
}

const idSchema = z.object({ id: z.string().uuid() });

type Target = { id: string; email: string | null; role: (typeof userRoles)[number] };

/** Lee al usuario objetivo con la sesión del actor: si RLS no lo deja verlo, no puede tocarlo. */
async function loadTarget(formData: FormData): Promise<Target | string> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return "Petición inválida. Vuelve a cargar la página.";
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, email, role")
    .eq("id", parsed.data.id)
    .maybeSingle();
  return data ?? "No encontramos a esa persona. Vuelve a cargar la página.";
}

export async function resendInvitation(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  await requireRole(managerRoles);
  const target = await loadTarget(formData);
  if (typeof target === "string") return { ok: false, message: target };
  if (!target.email) return { ok: false, message: "Esa cuenta no tiene correo." };

  const admin = createAdminClient();
  const { data: authUser } = await admin.auth.admin.getUserById(target.id);
  if (authUser.user?.last_sign_in_at || authUser.user?.email_confirmed_at) {
    return {
      ok: false,
      message:
        "Esa persona ya aceptó la invitación. Si olvidó su contraseña, que use Recuperar contraseña.",
    };
  }

  const { error } = await admin.auth.admin.inviteUserByEmail(target.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?siguiente=/restablecer`,
  });
  if (error) return { ok: false, message: `No se reenvió la invitación: ${error.message}` };
  return { ok: true, message: `Invitación reenviada a ${target.email}.` };
}

export async function forceSignOut(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requireRole(managerRoles);
  const target = await loadTarget(formData);
  if (typeof target === "string") return { ok: false, message: target };
  if (target.id === actor.id)
    return { ok: false, message: "Para cerrar tu propia sesión usa Salir." };
  if (target.role === "owner" && actor.role !== "owner") {
    return { ok: false, message: "Solo un owner puede cerrar la sesión de otro owner." };
  }

  const { data, error } = await createAdminClient().rpc("force_sign_out", { target: target.id });
  if (error) return { ok: false, message: `No se cerraron sus sesiones: ${error.message}` };
  return {
    ok: true,
    message: `Sesiones cerradas: ${data ?? 0}. Su acceso actual vence en menos de una hora y tendrá que volver a entrar.`,
  };
}

export async function deleteUserWithoutActivity(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await requireRole(managerRoles);
  const target = await loadTarget(formData);
  if (typeof target === "string") return { ok: false, message: target };
  if (target.id === actor.id) return { ok: false, message: "No puedes eliminar tu propia cuenta." };
  if (target.role === "owner") {
    return {
      ok: false,
      message: "Un owner no se elimina. Quítale el rol owner primero (otro owner debe hacerlo).",
    };
  }
  if (
    String(formData.get("confirmacion") ?? "")
      .trim()
      .toLowerCase() !== (target.email ?? "").toLowerCase()
  ) {
    return { ok: false, message: `Escribe ${target.email} para confirmar.` };
  }

  const admin = createAdminClient();
  const { data: activity, error: activityError } = await admin.rpc("user_activity", {
    target: target.id,
  });
  if (activityError)
    return { ok: false, message: `No se pudo revisar su actividad: ${activityError.message}` };
  const counts = Object.entries((activity ?? {}) as Record<string, number>).filter(
    ([, count]) => Number(count) > 0,
  );
  if (counts.length > 0) {
    const detail = counts.map(([kind, count]) => `${count} en ${kind}`).join(", ");
    return {
      ok: false,
      message: `Tiene actividad registrada (${detail}). Desactívala en lugar de eliminarla.`,
    };
  }

  const { error } = await admin.auth.admin.deleteUser(target.id);
  if (error)
    return { ok: false, message: `No se eliminó: ${error.message}. Desactívala en su lugar.` };

  await admin.from("audit_log").insert({
    actor_id: actor.id,
    action: "user_deleted",
    entity: "profiles",
    entity_id: target.id,
    diff: { email: target.email, role: target.role },
  });
  revalidatePath("/admin/usuarios");
  return { ok: true, message: `Cuenta de ${target.email} eliminada.` };
}
