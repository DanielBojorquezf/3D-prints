/** JSON con llaves ordenadas: el mismo objeto siempre da el mismo texto (caché de rebanado §8.8). */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Llave de caché del rebanado: versión o borrador + perfil + asignación de filamentos + parámetros. */
export async function sliceCacheKey(input: {
  modelVersionId: string | null;
  draftId: string | null;
  profileId: string;
  filamentMap: Record<string, string>;
  params: Record<string, unknown>;
}) {
  const paramsHash = await sha256(stableStringify(input.params));
  const cacheKey = await sha256(
    stableStringify({
      v: input.modelVersionId,
      d: input.draftId,
      p: input.profileId,
      f: input.filamentMap,
      h: paramsHash,
    }),
  );
  return { paramsHash, cacheKey };
}
