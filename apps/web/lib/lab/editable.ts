type ParamDef = {
  type?: string;
  label?: string;
  customer_editable?: boolean;
};

type ManifestShape = {
  parts?: { label?: string }[];
  params?: Record<string, ParamDef>;
};

function asManifest(value: unknown): ManifestShape | null {
  if (!value || typeof value !== "object" || !("parts" in value)) return null;
  return value as ManifestShape;
}

/** Lista corta de lo que el manifiesto permite cambiar. La foto de la tarjeta no es el visor. */
export function editableSummary(manifest: unknown) {
  const parsed = asManifest(manifest);
  if (!parsed || !Array.isArray(parsed.parts) || parsed.parts.length === 0) {
    return "Sin plantillizar. La foto es del autor o del catálogo, no una vista de Bambu Studio. Con el archivo 3D se puede escalar, girar y reparar.";
  }

  const params = parsed.params ?? {};
  const customer = Object.values(params)
    .filter((param) => param.customer_editable && param.label)
    .map((param) => param.label as string);
  const workshop = Object.values(params)
    .filter((param) => !param.customer_editable && param.label)
    .map((param) => param.label as string);
  const colors = parsed.parts.flatMap((part) => (part.label ? [`color de ${part.label.toLowerCase()}`] : []));

  const bits = [
    ...customer.map((label) => `${label} (el cliente)`),
    ...colors,
    ...workshop,
  ];
  if (bits.length === 0) return "Plantillizado, pero el manifiesto no marca parámetros ni partes con nombre.";
  return `Se puede cambiar: ${bits.join(", ")}.`;
}
