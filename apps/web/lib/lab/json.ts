import type { Json } from "@impresiones/shared";

/** Copia un valor a JSON puro para guardarlo en columnas jsonb (quita undefined y funciones). Null se guarda como {}. */
export function toJson(value: unknown): NonNullable<Json> {
  return (JSON.parse(JSON.stringify(value ?? {})) as Json) ?? {};
}
