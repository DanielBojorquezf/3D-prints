/** Traduce errores técnicos frecuentes del worker a algo accionable. */
export function explainJobError(error: string | null): string {
  if (!error) return "El trabajo falló sin mensaje. Revisa los logs del worker.";
  const text = error.toLowerCase();
  if (text.includes("timeout") || text.includes("timed out")) return "Se agotó el tiempo. Prueba con una malla más ligera o sube el límite del job.";
  if (text.includes("manifold")) return "La malla no es cerrada (no manifold). Usa «Reparar» en el editor y vuelve a intentar.";
  if (text.includes("not found") || text.includes("no such file") || text.includes("404")) return "El worker no encontró el archivo en Storage. Vuelve a subirlo.";
  if (text.includes("orca") || text.includes("slicer")) return `OrcaSlicer no pudo rebanar: ${error}`;
  if (text.includes("generator") || text.includes("generador")) return `El generador paramétrico falló: ${error}`;
  return error;
}
