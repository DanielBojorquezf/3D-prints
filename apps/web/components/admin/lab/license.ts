import type { licenseLabels } from "@impresiones/shared";

export function licenseVariant(license: keyof typeof licenseLabels, hasThirdPartyIp: boolean) {
  if (hasThirdPartyIp || license === "nc" || license === "unknown") return "destructive" as const;
  if (license === "cc_by") return "warning" as const;
  return "success" as const;
}

export function sourceLabel(sourceType: string, sourceUrl: string | null) {
  if (sourceUrl?.includes("makerworld.com")) return "MakerWorld";
  if (sourceType === "parametric") return "Paramétrico propio";
  if (sourceType === "ai_generated") return "Generado con IA";
  return "Archivo subido";
}
