/** Límites por acción. `capacity` intentos que se recargan por completo en `refillSeconds`. */
export const rateLimits = {
  login: { capacity: 10, refillSeconds: 15 * 60, label: "intentos de entrar" },
  loginIp: { capacity: 60, refillSeconds: 15 * 60, label: "intentos de entrar desde tu red" },
  magicLink: { capacity: 5, refillSeconds: 15 * 60, label: "enlaces al correo" },
  signup: { capacity: 20, refillSeconds: 60 * 60, label: "registros desde tu red" },
  passwordReset: { capacity: 5, refillSeconds: 60 * 60, label: "enlaces para cambiar contraseña" },
  lead: { capacity: 10, refillSeconds: 60 * 60, label: "solicitudes de pedido especial" },
  mfa: { capacity: 10, refillSeconds: 15 * 60, label: "códigos de verificación" },
  ai: { capacity: 30, refillSeconds: 10 * 60, label: "mensajes al asistente" },
} as const;

export type RateLimitBucket = keyof typeof rateLimits;

/** Normaliza la llave: minúsculas, sin espacios y con tope de largo para no inflar la tabla. */
export function rateLimitKey(bucket: RateLimitBucket, identity: string[]) {
  const parts = identity.map((part) => part.trim().toLowerCase().replace(/\s+/g, "").slice(0, 200));
  return [bucket, ...parts].join(":");
}

export function rateLimitMessage(bucket: RateLimitBucket) {
  const { refillSeconds, label } = rateLimits[bucket];
  const minutes = Math.round(refillSeconds / 60);
  return `Hiciste demasiados ${label} seguidos. Espera ${minutes} minutos e intenta de nuevo.`;
}
