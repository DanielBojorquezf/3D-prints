/**
 * Secciones del panel que se pueden ocultar sin borrarlas (docs/decisiones/0007-sistema-de-diseno.md).
 *
 * Ocultar una sección quita sus enlaces del menú y de las demás pantallas. Sus rutas, sus datos y sus
 * permisos siguen intactos: basta poner el valor en `true` para que vuelva a aparecer.
 */
export type AdminFeature = "lab";

export const adminFeatures: Record<AdminFeature, boolean> = {
  /** Biblioteca de modelos 3D, editor, asistente de IA y rebanado (`/admin/lab`). */
  lab: false,
};
