/** Roles que necesitan MFA TOTP (aal2) para entrar a /admin (spec §6.2). */
export const mfaRequiredRoles = ["owner", "admin"] as const;

/**
 * MFA obligatoria por defecto en producción. En local se activa con AUTH_MFA_ENFORCED=true
 * cuando Supabase ya corre con [auth.mfa.totp] habilitado (requiere `supabase stop && supabase start`).
 */
export function isMfaEnforced(env: Record<string, string | undefined> = process.env) {
  const flag = env.AUTH_MFA_ENFORCED?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return env.NODE_ENV === "production";
}

/** True si este rol necesita aal2 y la sesión todavía no la tiene. */
export function needsMfaStepUp(role: unknown, aal: unknown, enforced: boolean) {
  if (!enforced) return false;
  if (typeof role !== "string" || !(mfaRequiredRoles as readonly string[]).includes(role))
    return false;
  return aal !== "aal2";
}
