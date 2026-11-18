import "server-only";

import type { UserRole } from "@impresiones/shared";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { isMfaEnforced, needsMfaStepUp } from "@/lib/mfa";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string;
  role: UserRole | null;
  fullName: string;
  /** Nivel de verificación de la sesión: "aal2" si ya pasó el código TOTP. */
  aal: string;
};

/** Lee la sesión y el perfil. Devuelve null si no hay sesión. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // supabase-js lee el reloj al validar la sesión; Next.js exige marcar la petición como dinámica antes.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, is_active, email")
    .eq("id", claims.sub)
    .maybeSingle();

  return {
    id: claims.sub,
    email: profile?.email ?? (typeof claims.email === "string" ? claims.email : ""),
    role: profile?.is_active === false ? null : (profile?.role ?? null),
    fullName: profile?.full_name ?? "",
    aal: typeof claims.aal === "string" ? claims.aal : "aal1",
  };
}

/** Exige sesión con uno de los roles (y MFA para owner/admin). Úsalo al inicio de páginas y Server Actions. */
export async function requireRole(roles: readonly UserRole[]) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.role || !roles.includes(user.role)) redirect("/sin-acceso");
  if (needsMfaStepUp(user.role, user.aal, isMfaEnforced())) redirect("/mfa");
  return user;
}

export const catalogRoles = ["owner", "admin", "ventas"] as const satisfies readonly UserRole[];
export const labRoles = ["owner", "admin", "lab"] as const satisfies readonly UserRole[];
export const managerRoles = ["owner", "admin"] as const satisfies readonly UserRole[];
export const staffRoleList = [
  "owner",
  "admin",
  "lab",
  "ventas",
] as const satisfies readonly UserRole[];
