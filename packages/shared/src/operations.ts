import { z } from "zod";

import {
  BUILD_VOLUME_MM,
  MAX_AMS_SLOTS,
  allowedOperations,
  charsets,
  type Manifest,
  type ParamValue,
} from "./manifest";

/** Operaciones de edición (spec §8.4). El worker las ejecuta; la IA y el formulario solo las proponen. */

const faces = ["top", "bottom", "front", "back", "left", "right"] as const;
export const faceSchema = z.enum(faces);
export const faceLabels: Record<(typeof faces)[number], string> = {
  top: "arriba",
  bottom: "abajo",
  front: "frente",
  back: "atrás",
  left: "izquierda",
  right: "derecha",
};

const paramValue = z.union([z.string().max(200), z.number().finite(), z.boolean()]);

export const setParamsOp = z
  .object({ op: z.literal("set_params"), params: z.record(z.string().min(1).max(40), paramValue) })
  .strict();

export const setTextOp = z
  .object({ op: z.literal("set_text"), zone: z.string().min(1).max(40), text: z.string().max(200) })
  .strict();

export const setPartFilamentOp = z
  .object({ op: z.literal("set_part_filament"), part: z.string().min(1).max(40), filament_id: z.string().min(1).max(80) })
  .strict();

export const setColorLayersOp = z
  .object({
    op: z.literal("set_color_layers"),
    layers: z
      .array(z.object({ from_z_mm: z.number().min(0).max(BUILD_VOLUME_MM), filament_id: z.string().min(1).max(80) }).strict())
      .min(1)
      .max(16),
  })
  .strict();

export const scaleOp = z
  .object({
    op: z.literal("scale"),
    factor: z.number().positive().max(10).optional(),
    x: z.number().positive().max(10).optional(),
    y: z.number().positive().max(10).optional(),
    z: z.number().positive().max(10).optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.factor !== undefined && value.x === undefined && value.y === undefined && value.z === undefined) ||
      (value.factor === undefined && value.x !== undefined && value.y !== undefined && value.z !== undefined),
    { message: "Escala con un factor uniforme o con x, y y z, no ambos." },
  );

export const rotateOp = z
  .object({
    op: z.literal("rotate"),
    x_deg: z.number().min(-360).max(360).default(0),
    y_deg: z.number().min(-360).max(360).default(0),
    z_deg: z.number().min(-360).max(360).default(0),
  })
  .strict();

export const placeOnFaceOp = z.object({ op: z.literal("place_on_face"), face: faceSchema }).strict();

export const addTextOp = z
  .object({
    op: z.literal("add_text"),
    text: z.string().min(1).max(60),
    face: faceSchema,
    size_mm: z.number().positive().max(200),
    depth_mm: z.number().positive().max(20).default(1),
    mode: z.enum(["emboss", "engrave"]),
    font: z.string().min(1).max(80).optional(),
    position: z.object({ u: z.number().min(0).max(1), v: z.number().min(0).max(1) }).strict().optional(),
  })
  .strict();

export const addHoleOp = z
  .object({
    op: z.literal("add_hole"),
    diameter_mm: z.number().positive().max(100),
    depth_mm: z.number().positive().max(256).optional(),
    purpose: z.enum(["hang", "magnet"]).default("hang"),
    position: z.union([
      z.enum(["top_center", "top_left", "top_right", "center"]),
      z.object({ x_mm: z.number(), y_mm: z.number() }).strict(),
    ]),
  })
  .strict();

export const repairOp = z.object({ op: z.literal("repair") }).strict();
export const splitByColorOp = z.object({ op: z.literal("split_by_color") }).strict();

export const operationSchema = z.union([
  setParamsOp,
  setTextOp,
  setPartFilamentOp,
  setColorLayersOp,
  scaleOp,
  rotateOp,
  placeOnFaceOp,
  addTextOp,
  addHoleOp,
  repairOp,
  splitByColorOp,
]);

export type Operation = z.infer<typeof operationSchema>;
export const operationListSchema = z.array(operationSchema).min(1).max(20);

/** Forma que usa el worker (`Assembly.apply_filament_map`): parte → { filament_id, slot? }. */
export const workerFilamentMapSchema = z.record(
  z.string(),
  z.object({ filament_id: z.string().min(1), slot: z.number().int().min(1).max(16).optional() }).strict(),
);
export type WorkerFilamentMap = z.infer<typeof workerFilamentMapSchema>;

export function toWorkerFilamentMap(filamentMap: Record<string, string>): WorkerFilamentMap {
  return Object.fromEntries(Object.entries(filamentMap).map(([part, filamentId]) => [part, { filament_id: filamentId }]));
}

/** Payload del job `apply_edit` que encola la web (draft) y consume el worker. */
export const applyEditPayloadSchema = z
  .object({
    draft_id: z.string().uuid(),
    model_version_id: z.string().uuid(),
    params: z.record(z.string(), paramValue),
    filament_map: workerFilamentMapSchema,
    operations: z.array(operationSchema).max(40),
  })
  .strict();
export type ApplyEditPayload = z.infer<typeof applyEditPayloadSchema>;

export type FilamentOption = { id: string; name: string; hex: string; material: string; stock_g: number | null };

export type ValidationContext = {
  /** Si es `customer`, solo se aceptan parámetros con `customer_editable`. */
  actor: "staff" | "customer";
  params: Record<string, ParamValue>;
  filamentMap: Record<string, string>;
  filaments?: FilamentOption[];
  bboxMm?: { x: number; y: number; z: number } | null;
};

export type ValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  /** Estado resultante después de aplicar las operaciones válidas, para mostrarlo antes de encolar. */
  params: Record<string, ParamValue>;
  filamentMap: Record<string, string>;
  scale: { x: number; y: number; z: number };
};

const fmt = (value: number) => new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 }).format(value);

function checkText(text: string, charset: keyof typeof charsets, min: number, max: number, label: string) {
  if (text.length < min) return `${label} necesita al menos ${min} ${min === 1 ? "carácter" : "caracteres"}.`;
  if (text.length > max) return `${label} mide ${text.length} caracteres; el máximo para este modelo es ${max}.`;
  if (text.length > 0 && !charsets[charset].pattern.test(text)) {
    return `${label} solo acepta ${charsets[charset].description}.`;
  }
  return null;
}

function checkParam(manifest: Manifest, key: string, value: ParamValue, actor: ValidationContext["actor"]): string | null {
  const def = manifest.params[key];
  if (!def) {
    const known = Object.keys(manifest.params);
    return `El parámetro «${key}» no existe en este modelo.${known.length ? ` Los disponibles son: ${known.join(", ")}.` : ""}`;
  }
  const label = def.label ?? key;
  if (actor === "customer" && !def.customer_editable) return `«${label}» no lo puede cambiar el cliente.`;
  switch (def.type) {
    case "string":
      if (typeof value !== "string") return `«${label}» debe ser texto.`;
      return checkText(value, def.charset, def.min_len, def.max_len, `«${label}»`);
    case "enum":
      if (typeof value !== "string" || !def.values.includes(value)) {
        return `«${label}» acepta solo: ${def.values.join(", ")}.`;
      }
      return null;
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) return `«${label}» debe ser un número.`;
      if (value < def.min || value > def.max) {
        return `«${label}» vale ${fmt(value)}; debe quedar entre ${fmt(def.min)} y ${fmt(def.max)}${def.unit === "mm" ? " mm" : ""}.`;
      }
      if (def.step) {
        const steps = (value - def.min) / def.step;
        if (Math.abs(steps - Math.round(steps)) > 1e-6) return `«${label}» va en pasos de ${fmt(def.step)} desde ${fmt(def.min)}.`;
      }
      return null;
    }
    case "boolean":
      return typeof value === "boolean" ? null : `«${label}» es sí o no.`;
    case "image":
      return typeof value === "string" && value.length > 0 ? null : `«${label}» necesita una imagen subida.`;
  }
}

/**
 * Valida operaciones contra el manifiesto antes de crear un borrador o encolar un job.
 * Es puro: no lee la base. Los mensajes dicen qué pasó y cómo arreglarlo.
 */
export function validateOperations(manifest: Manifest, operations: Operation[], context: ValidationContext): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const params = { ...context.params };
  const filamentMap = { ...context.filamentMap };
  const scale = { x: 1, y: 1, z: 1 };
  const allowed = allowedOperations(manifest);
  const filamentById = new Map((context.filaments ?? []).map((filament) => [filament.id, filament]));
  const minLetter = manifest.constraints.min_letter_height_mm;

  for (const operation of operations) {
    if (!allowed.includes(operation.op)) {
      errors.push(`Este modelo no permite la operación ${operation.op}. Permitidas: ${allowed.join(", ")}.`);
      continue;
    }
    if (context.actor === "customer" && operation.op !== "set_params" && operation.op !== "set_text" && operation.op !== "set_part_filament") {
      errors.push("El cliente solo puede cambiar texto, color y los parámetros marcados como editables.");
      continue;
    }
    switch (operation.op) {
      case "set_params":
        for (const [key, value] of Object.entries(operation.params)) {
          const problem = checkParam(manifest, key, value, context.actor);
          if (problem) errors.push(problem);
          else params[key] = value;
        }
        break;
      case "set_text": {
        const zone = manifest.text_zones.find((item) => item.id === operation.zone);
        if (!zone) {
          const zones = manifest.text_zones.map((item) => item.id);
          errors.push(
            zones.length
              ? `La zona de texto «${operation.zone}» no existe. Usa una de: ${zones.join(", ")}.`
              : "Este modelo no tiene zonas de texto. Plantillízalo primero o usa add_text.",
          );
          break;
        }
        if (zone.param) {
          const problem = checkParam(manifest, zone.param, operation.text, context.actor);
          if (problem) errors.push(problem);
          else params[zone.param] = operation.text;
        } else if (zone.max_chars && operation.text.length > zone.max_chars) {
          errors.push(`El texto mide ${operation.text.length} caracteres; el máximo de la zona «${zone.id}» es ${zone.max_chars}.`);
        }
        break;
      }
      case "set_part_filament": {
        const part = manifest.parts.find((item) => item.id === operation.part);
        if (!part) {
          errors.push(`La parte «${operation.part}» no existe. Partes: ${manifest.parts.map((item) => item.id).join(", ")}.`);
          break;
        }
        if (context.filaments) {
          const filament = filamentById.get(operation.filament_id);
          if (!filament) {
            errors.push(`El filamento «${operation.filament_id}» no está en el catálogo. Elige uno de la lista de filamentos.`);
            break;
          }
          if (filament.stock_g !== null && filament.stock_g <= 0) {
            const available = (context.filaments ?? []).filter((item) => item.stock_g === null || item.stock_g > 0);
            errors.push(
              `No hay ${filament.name} en existencia.${available.length ? ` Disponibles: ${available.map((item) => item.name).join(", ")}.` : ""}`,
            );
            break;
          }
        }
        filamentMap[part.id] = operation.filament_id;
        break;
      }
      case "set_color_layers":
        if (manifest.color_mode !== "by_height") errors.push("Este modelo se colorea por parte, no por altura.");
        break;
      case "scale": {
        const next = operation.factor
          ? { x: operation.factor, y: operation.factor, z: operation.factor }
          : { x: operation.x ?? 1, y: operation.y ?? 1, z: operation.z ?? 1 };
        scale.x *= next.x;
        scale.y *= next.y;
        scale.z *= next.z;
        const { min_scale, max_scale } = manifest.constraints;
        const largest = Math.max(scale.x, scale.y, scale.z);
        const smallest = Math.min(scale.x, scale.y, scale.z);
        if (max_scale !== undefined && largest > max_scale) {
          errors.push(`Pediste ${fmt(largest * 100)}%; la escala máxima para este modelo es ${fmt(max_scale * 100)}%.`);
        }
        if (min_scale !== undefined && smallest < min_scale) {
          errors.push(`Pediste ${fmt(smallest * 100)}%; la escala mínima para este modelo es ${fmt(min_scale * 100)}%.`);
        }
        break;
      }
      case "add_text": {
        const required = minLetter ?? Math.min(...manifest.text_zones.map((zone) => zone.min_letter_height_mm), Infinity);
        if (Number.isFinite(required) && operation.size_mm < required) {
          errors.push(`El texto mide ${fmt(operation.size_mm)} mm de alto; el mínimo para este modelo es ${fmt(required)} mm.`);
        }
        break;
      }
      case "add_hole":
        if (operation.diameter_mm < manifest.constraints.min_wall_mm) {
          warnings.push(`Un agujero de ${fmt(operation.diameter_mm)} mm puede cerrarse al imprimir. Usa al menos 2 mm.`);
        }
        break;
      default:
        break;
    }
  }

  if (context.bboxMm && manifest.constraints.fits_build_volume) {
    const size = { x: context.bboxMm.x * scale.x, y: context.bboxMm.y * scale.y, z: context.bboxMm.z * scale.z };
    if (size.x > BUILD_VOLUME_MM || size.y > BUILD_VOLUME_MM || size.z > BUILD_VOLUME_MM) {
      errors.push(
        `Con esa escala la pieza mide ${fmt(size.x)} × ${fmt(size.y)} × ${fmt(size.z)} mm y no cabe en ${BUILD_VOLUME_MM} × ${BUILD_VOLUME_MM} × ${BUILD_VOLUME_MM} mm.`,
      );
    }
  }

  const colors = new Set(manifest.parts.map((part) => filamentMap[part.id] ?? part.default_filament ?? part.id));
  if (colors.size > Math.min(manifest.constraints.max_colors, MAX_AMS_SLOTS)) {
    warnings.push(`La pieza usa ${colors.size} colores; el AMS tiene ${MAX_AMS_SLOTS} ranuras y hará falta cambiar carrete a mano.`);
  }

  return { ok: errors.length === 0, errors, warnings, params, filamentMap, scale };
}

/** Descripción corta en español de una operación, para el chat y el historial. */
export function describeOperation(operation: Operation): string {
  switch (operation.op) {
    case "set_params":
      return `Cambiando ${Object.entries(operation.params)
        .map(([key, value]) => `${key} a ${typeof value === "boolean" ? (value ? "sí" : "no") : `«${value}»`}`)
        .join(", ")}`;
    case "set_text":
      return `Cambiando texto a «${operation.text}»`;
    case "set_part_filament":
      return `Cambiando el color de ${operation.part}`;
    case "set_color_layers":
      return `Cambiando colores por altura (${operation.layers.length} cambios)`;
    case "scale":
      return operation.factor
        ? `Escalando al ${fmt(operation.factor * 100)}%`
        : `Escalando a ${fmt((operation.x ?? 1) * 100)}% × ${fmt((operation.y ?? 1) * 100)}% × ${fmt((operation.z ?? 1) * 100)}%`;
    case "rotate":
      return `Girando ${fmt(operation.x_deg)}°, ${fmt(operation.y_deg)}°, ${fmt(operation.z_deg)}°`;
    case "place_on_face":
      return `Apoyando la pieza sobre la cara de ${faceLabels[operation.face]}`;
    case "add_text":
      return `${operation.mode === "emboss" ? "Agregando en relieve" : "Grabando"} «${operation.text}» (${fmt(operation.size_mm)} mm)`;
    case "add_hole":
      return `Agregando un agujero de ${fmt(operation.diameter_mm)} mm`;
    case "repair":
      return "Reparando la malla";
    case "split_by_color":
      return "Separando cuerpos en partes";
  }
}
