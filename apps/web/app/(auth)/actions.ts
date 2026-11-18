"use server";

import {
  loginSchema,
  magicLinkSchema,
  newPasswordSchema,
  resetRequestSchema,
  signupSchema,
  staffRoles,
} from "@impresiones/shared";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  clientIp,
  firstExhausted,
  rateLimitMessage,
  type RateLimitBucket,
} from "@/lib/security/rate-limit";
import { isGoogleEnabled } from "@/lib/auth-providers";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { message: string; ok?: boolean; fieldErrors?: Record<string, string> };

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

/** Solo rutas internas: evita redirecciones abiertas a otro dominio. */
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "";
}

async function limited(checks: [RateLimitBucket, ...string[]][]): Promise<AuthState | null> {
  const bucket = await firstExhausted(checks);
  return bucket ? { message: rateLimitMessage(bucket) } : null;
}

async function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const proto =
    list.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

async function homeFor(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
  return data && (staffRoles as readonly string[]).includes(data.role) ? "/admin" : "/cuenta";
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success)
    return { message: "Revisa los campos marcados.", fieldErrors: fieldErrors(parsed.error) };
  const blocked = await limited([
    ["loginIp", await clientIp()],
    ["login", parsed.data.email],
  ]);
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    return {
      message:
        "El correo o la contraseña no coinciden. Revisa ambos o entra con un enlace a tu correo.",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profile?.is_active === false) {
    await supabase.auth.signOut();
    return { message: "Tu cuenta está desactivada. Pide a un admin del taller que la reactive." };
  }

  redirect(safeNext(formData.get("siguiente")) || (await homeFor(data.user.id)));
}

export async function sendMagicLink(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = magicLinkSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success)
    return { message: "Revisa los campos marcados.", fieldErrors: fieldErrors(parsed.error) };

  const blocked = await limited([
    ["loginIp", await clientIp()],
    ["magicLink", parsed.data.email],
  ]);
  if (blocked) return blocked;

  const next = safeNext(formData.get("siguiente"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${await siteOrigin()}/auth/callback${next ? `?siguiente=${encodeURIComponent(next)}` : ""}`,
    },
  });
  if (error && error.status !== 422 && error.status !== 400) {
    return {
      message: `No se pudo enviar el enlace: ${error.message}. Espera un minuto e intenta de nuevo.`,
    };
  }
  return {
    ok: true,
    message: "Si el correo tiene cuenta, te llegó un enlace para entrar. Vence en una hora.",
  };
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signupSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success)
    return { message: "Revisa los campos marcados.", fieldErrors: fieldErrors(parsed.error) };
  const blocked = await limited([["signup", await clientIp()]]);
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?siguiente=/cuenta`,
    },
  });
  if (error) {
    if (error.code === "user_already_exists") {
      return { message: "Ese correo ya tiene cuenta. Entra o recupera tu contraseña." };
    }
    return { message: `No se pudo crear la cuenta: ${error.message}` };
  }
  if (!data.session) {
    return {
      ok: true,
      message: "Cuenta creada. Confirma tu correo con el enlace que te enviamos para entrar.",
    };
  }
  redirect("/cuenta");
}

export async function requestPasswordReset(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = resetRequestSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success)
    return { message: "Revisa los campos marcados.", fieldErrors: fieldErrors(parsed.error) };
  const blocked = await limited([
    ["loginIp", await clientIp()],
    ["passwordReset", parsed.data.email],
  ]);
  if (blocked) return blocked;

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?siguiente=/restablecer`,
  });
  return {
    ok: true,
    message: "Si el correo tiene cuenta, te llegó un enlace para cambiar la contraseña.",
  };
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success)
    return { message: "Revisa los campos marcados.", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) {
    return { message: "El enlace venció. Pide uno nuevo en Recuperar contraseña." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: `No se pudo cambiar la contraseña: ${error.message}` };
  redirect(await homeFor(claims.claims.sub));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function signInWithGoogle(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!(await isGoogleEnabled())) {
    return {
      message:
        "Entrar con Google todavía no está activado en esta tienda. Entra con tu correo y contraseña o con un enlace al correo.",
    };
  }
  const next = safeNext(formData.get("siguiente"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await siteOrigin()}/auth/callback${next ? `?siguiente=${encodeURIComponent(next)}` : ""}`,
    },
  });
  if (error || !data.url)
    return {
      message: `No se pudo abrir Google: ${error?.message ?? "sin URL"}. Intenta de nuevo.`,
    };
  redirect(data.url);
}

const mfaCodeSchema = z.object({
  factorId: z.string().uuid("Vuelve a cargar la página e intenta de nuevo."),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Escribe los 6 números que muestra tu app de autenticación."),
});

export async function verifyMfaChallenge(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = mfaCodeSchema.safeParse({
    factorId: formData.get("factorId"),
    code: formData.get("code"),
  });
  if (!parsed.success)
    return { message: "Revisa el código.", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) return { message: "Tu sesión venció. Entra de nuevo." };
  const blocked = await limited([["mfa", claims.claims.sub]]);
  if (blocked) return blocked;

  const { error } = await supabase.auth.mfa.challengeAndVerify(parsed.data);
  if (error) {
    return {
      message:
        "El código no coincide o ya cambió. Escribe el código que muestra tu app en este momento.",
    };
  }
  redirect(safeNext(formData.get("siguiente")) || "/admin");
}
