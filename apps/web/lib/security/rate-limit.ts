import "server-only";

import { headers } from "next/headers";

import { createAdminClient } from "@/lib/supabase/admin";

import { rateLimitKey, rateLimits, type RateLimitBucket } from "./rate-limit-config";

export { rateLimitMessage, rateLimits, type RateLimitBucket } from "./rate-limit-config";

/** IP del cliente según el proxy de Vercel o Docker. */
export async function clientIp() {
  const list = await headers();
  const forwarded = list.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || list.get("x-real-ip") || "desconocida";
}

/**
 * Toma una ficha del bucket en Postgres (`rate_limit_take`). Devuelve false si se agotó.
 * Si la base no responde, deja pasar: Supabase Auth tiene su propio límite por IP detrás.
 */
export async function takeToken(bucket: RateLimitBucket, ...identity: string[]): Promise<boolean> {
  const { capacity, refillSeconds } = rateLimits[bucket];
  try {
    const { data, error } = await createAdminClient().rpc("rate_limit_take", {
      p_key: rateLimitKey(bucket, identity),
      p_capacity: capacity,
      p_refill_seconds: refillSeconds,
    });
    if (error) {
      console.error(`rate_limit_take(${bucket}) falló: ${error.message}`);
      return true;
    }
    return data !== false;
  } catch (error) {
    console.error(`rate_limit_take(${bucket}) falló`, error);
    return true;
  }
}

/** Revisa varias llaves (por IP y por correo, por ejemplo) y devuelve el primer bucket agotado. */
export async function firstExhausted(
  checks: [RateLimitBucket, ...string[]][],
): Promise<RateLimitBucket | null> {
  const results = await Promise.all(
    checks.map(([bucket, ...identity]) => takeToken(bucket, ...identity)),
  );
  const index = results.indexOf(false);
  return index === -1 ? null : checks[index][0];
}
