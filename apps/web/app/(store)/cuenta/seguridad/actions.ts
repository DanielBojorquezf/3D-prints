"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { firstExhausted, rateLimitMessage } from "@/lib/security/rate-limit";
import { shopName } from "@/lib/store/brand";
import { createClient } from "@/lib/supabase/server";

export type EnrollResult =
  { ok: true; factorId: string; qrCode: string; secret: string } | { ok: false; message: string };

export type SecurityState = { ok: boolean; message: string };

const disabledMessage =
  "La verificación en dos pasos está apagada en el servidor de autenticación. Activa [auth.mfa.totp] en supabase/config.toml y reinicia Supabase.";

export async function startTotpEnrollment(): Promise<EnrollResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };

  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // Los intentos que no se terminaron ocupan lugar (máximo 10 factores); se limpian antes de empezar otro.
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: shopName,
    friendlyName: `App de autenticación ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
  });
  if (error || !data) {
    if (error?.code === "mfa_totp_enroll_not_enabled")
      return { ok: false, message: disabledMessage };
    return {
      ok: false,
      message: `No se pudo empezar la configuración: ${error?.message ?? "sin respuesta"}.`,
    };
  }
  return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

const verifySchema = z.object({
  factorId: z.string().uuid(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Escribe los 6 números que muestra tu app de autenticación."),
});

function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "";
}

export async function confirmTotpEnrollment(
  _prev: SecurityState,
  formData: FormData,
): Promise<SecurityState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const parsed = verifySchema.safeParse({
    factorId: formData.get("factorId"),
    code: formData.get("code"),
  });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa el código." };

  const blocked = await firstExhausted([["mfa", user.id]]);
  if (blocked) return { ok: false, message: rateLimitMessage(blocked) };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify(parsed.data);
  if (error) {
    return {
      ok: false,
      message:
        "El código no coincide. Revisa que la hora del teléfono sea automática y escribe el código actual.",
    };
  }

  revalidatePath("/cuenta/seguridad");
  const next = safeNext(formData.get("siguiente"));
  if (next) redirect(next);
  return { ok: true, message: "Verificación en dos pasos activada." };
}

export async function removeFactor(
  _prev: SecurityState,
  formData: FormData,
): Promise<SecurityState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const factorId = z.string().uuid().safeParse(formData.get("factorId"));
  if (!factorId.success)
    return { ok: false, message: "Vuelve a cargar la página e intenta de nuevo." };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId: factorId.data });
  if (error) {
    if (error.code === "insufficient_aal") {
      return {
        ok: false,
        message:
          "Para quitar la app primero verifica un código en esta sesión con «Verificar código ahora».",
      };
    }
    return { ok: false, message: `No se quitó la app: ${error.message}` };
  }
  revalidatePath("/cuenta/seguridad");
  return { ok: true, message: "App de autenticación quitada." };
}
