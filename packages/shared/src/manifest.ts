import { z } from "zod";

/**
 * Manifiesto del modelo (spec §8.3). Contrato entre el modelo, el formulario de edición,
 * el personalizador de la tienda, la IA y el worker (pydantic en services/worker).
 * Las mismas fixtures de `packages/shared/fixtures/manifest` validan ambos lados.
 */

export const BUILD_VOLUME_MM = 256;
export const MAX_AMS_SLOTS = 4;

const identifier = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,39}$/, "Usa minúsculas, números y guion bajo, empezando con letra. Ejemplo: texto_frente.");

export const charsets = {
  letters_es_spaces: {
    pattern: /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]+$/u,
    description: "letras (incluidas acentos y ñ) y espacios",
  },
  letters_es: {
    pattern: /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$/u,
    description: "letras (incluidas acentos y ñ), sin espacios",
  },
  alnum_es_spaces: {
    pattern: /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,'&-]+$/u,
    description: "letras, números, espacios y los signos . , ' & -",
  },
  printable: {
    pattern: /^[^\p{Cc}\p{Cf}]+$/u,
    description: "cualquier carácter visible",
  },
} as const;

export type Charset = keyof typeof charsets;
export const charsetNames = Object.keys(charsets) as [Charset, ...Charset[]];

const paramBase = {
  label: z.string().trim().min(1).max(60).optional(),
  help: z.string().trim().max(200).optional(),
  customer_editable: z.boolean().default(false),
};

export const stringParamSchema = z
  .object({
    type: z.literal("string"),
    min_len: z.number().int().min(0).max(200).default(1),
    max_len: z.number().int().min(1).max(200),
    default: z.string().optional(),
    charset: z.enum(charsetNames).default("printable"),
    ...paramBase,
  })
  .strict();

export const enumParamSchema = z
  .object({
    type: z.literal("enum"),
    values: z.array(z.string().min(1).max(80)).min(1).max(50),
    default: z.string().optional(),
    ...paramBase,
  })
  .strict();

export const numberParamSchema = z
  .object({
    type: z.literal("number"),
    min: z.number(),
    max: z.number(),
    step: z.number().positive().optional(),
    default: z.number().optional(),
    unit: z.enum(["mm", "deg", "pct", "count"]).optional(),
    ...paramBase,
  })
  .strict();

export const booleanParamSchema = z
  .object({
    type: z.literal("boolean"),
    default: z.boolean().optional(),
    ...paramBase,
  })
  .strict();

/** Ruta en Storage de una imagen que se entrega al generar (litofanía). */
export const imageParamSchema = z
  .object({
    type: z.literal("image"),
    ...paramBase,
  })
  .strict();

export const paramSchema = z.discriminatedUnion("type", [
  stringParamSchema,
  enumParamSchema,
  numberParamSchema,
  booleanParamSchema,
  imageParamSchema,
]);

export type ParamDef = z.infer<typeof paramSchema>;
export type ParamValue = string | number | boolean;

export const partSchema = z
  .object({
    id: identifier,
    label: z.string().trim().min(1).max(60),
    default_filament: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const textZoneSchema = z
  .object({
    id: identifier,
    part: identifier,
    param: identifier.optional(),
    min_letter_height_mm: z.number().positive().max(100),
    max_chars: z.number().int().positive().max(200).optional(),
    font: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const colorLayerSchema = z
  .object({
    from_z_mm: z.number().min(0).max(BUILD_VOLUME_MM),
    filament: z.string().trim().min(1).max(80),
  })
  .strict();

export const operationNames = [
  "set_params",
  "set_text",
  "set_part_filament",
  "set_color_layers",
  "scale",
  "rotate",
  "place_on_face",
  "add_text",
  "add_hole",
  "repair",
  "split_by_color",
] as const;
export type OperationName = (typeof operationNames)[number];

/** Operaciones que aplican a cada tipo de manifiesto (spec §8.4). */
export const operationsByKind: Record<"parametric" | "mesh", readonly OperationName[]> = {
  parametric: ["set_params", "set_text", "set_part_filament", "scale", "rotate", "place_on_face"],
  mesh: [
    "set_text",
    "set_part_filament",
    "set_color_layers",
    "scale",
    "rotate",
    "place_on_face",
    "add_text",
    "add_hole",
    "repair",
    "split_by_color",
  ],
};

export const constraintsSchema = z
  .object({
    max_colors: z.number().int().min(1).max(16).default(MAX_AMS_SLOTS),
    min_wall_mm: z.number().positive().max(20).default(1.2),
    min_letter_height_mm: z.number().positive().max(100).optional(),
    fits_build_volume: z.boolean().default(true),
    max_scale: z.number().positive().max(10).optional(),
    min_scale: z.number().positive().max(10).optional(),
  })
  .strict();

const manifestObject = z
  .object({
    schema: z.literal(1),
    kind: z.enum(["parametric", "mesh"]),
    generator: z
      .string()
      .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, "El generador va como módulo.función, por ejemplo printlab.adorno_nombre.")
      .optional(),
    units: z.literal("mm"),
    parts: z.array(partSchema).min(1).max(32),
    color_mode: z.enum(["per_part", "by_height"]),
    color_layers: z.array(colorLayerSchema).max(16).optional(),
    params: z.record(identifier, paramSchema).default({}),
    text_zones: z.array(textZoneSchema).max(16).default([]),
    allowed_operations: z.array(z.enum(operationNames)).optional(),
    constraints: constraintsSchema.default({}),
  })
  .strict();

function inRange(def: ParamDef, value: ParamValue | undefined) {
  if (value === undefined || def.type === "image") return true;
  if (def.type === "number") return typeof value === "number" && value >= def.min && value <= def.max;
  if (def.type === "string") return typeof value === "string" && value.length >= def.min_len && value.length <= def.max_len;
  if (def.type === "enum") return typeof value === "string" && def.values.includes(value);
  return typeof value === "boolean";
}

export const manifestSchema = manifestObject.superRefine((manifest, ctx) => {
  const partIds = new Set<string>();
  manifest.parts.forEach((part, index) => {
    if (partIds.has(part.id)) {
      ctx.addIssue({ code: "custom", path: ["parts", index, "id"], message: `La parte «${part.id}» está repetida.` });
    }
    partIds.add(part.id);
  });

  if (manifest.kind === "parametric" && !manifest.generator) {
    ctx.addIssue({ code: "custom", path: ["generator"], message: "Un manifiesto paramétrico necesita el nombre del generador." });
  }
  if (manifest.kind === "mesh" && Object.keys(manifest.params).length > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["params"],
      message: "Una malla no tiene parámetros de forma. Usa operaciones permitidas (scale, add_text, add_hole).",
    });
  }

  if (manifest.color_mode === "by_height") {
    const layers = manifest.color_layers ?? [];
    if (layers.length === 0) {
      ctx.addIssue({ code: "custom", path: ["color_layers"], message: "El modo por altura necesita al menos un cambio de color." });
    }
    layers.forEach((layer, index) => {
      const previous = layers[index - 1];
      if (previous && layer.from_z_mm <= previous.from_z_mm) {
        ctx.addIssue({
          code: "custom",
          path: ["color_layers", index, "from_z_mm"],
          message: "Las alturas de cambio de color van de menor a mayor.",
        });
      }
    });
  } else if (manifest.color_layers && manifest.color_layers.length > 0) {
    ctx.addIssue({ code: "custom", path: ["color_layers"], message: "Las capas de color solo aplican con color_mode by_height." });
  }

  for (const [key, def] of Object.entries(manifest.params)) {
    if (def.type === "number") {
      if (def.min > def.max) {
        ctx.addIssue({ code: "custom", path: ["params", key, "min"], message: `En «${key}», el mínimo es mayor que el máximo.` });
      }
    }
    if (def.type === "string" && def.min_len > def.max_len) {
      ctx.addIssue({ code: "custom", path: ["params", key, "min_len"], message: `En «${key}», min_len es mayor que max_len.` });
    }
    if (def.type !== "image" && !inRange(def, def.default)) {
      ctx.addIssue({ code: "custom", path: ["params", key, "default"], message: `El valor por defecto de «${key}» está fuera de sus límites.` });
    }
    if (def.type === "string" && def.default !== undefined && def.default.length > 0 && !charsets[def.charset].pattern.test(def.default)) {
      ctx.addIssue({ code: "custom", path: ["params", key, "default"], message: `El valor por defecto de «${key}» usa caracteres fuera de su charset.` });
    }
  }

  const zoneIds = new Set<string>();
  manifest.text_zones.forEach((zone, index) => {
    if (zoneIds.has(zone.id)) {
      ctx.addIssue({ code: "custom", path: ["text_zones", index, "id"], message: `La zona de texto «${zone.id}» está repetida.` });
    }
    zoneIds.add(zone.id);
    if (!partIds.has(zone.part)) {
      ctx.addIssue({
        code: "custom",
        path: ["text_zones", index, "part"],
        message: `La zona «${zone.id}» apunta a la parte «${zone.part}», que no existe.`,
      });
    }
    if (manifest.kind === "parametric") {
      const def = zone.param ? manifest.params[zone.param] : undefined;
      if (!zone.param || !def || def.type !== "string") {
        ctx.addIssue({
          code: "custom",
          path: ["text_zones", index, "param"],
          message: `La zona «${zone.id}» debe apuntar a un parámetro de texto del manifiesto.`,
        });
      }
    }
  });

  const allowed = manifest.allowed_operations ?? [];
  allowed.forEach((operation, index) => {
    if (!operationsByKind[manifest.kind].includes(operation)) {
      ctx.addIssue({
        code: "custom",
        path: ["allowed_operations", index],
        message: `La operación ${operation} no aplica a un modelo ${manifest.kind === "mesh" ? "de malla" : "paramétrico"}.`,
      });
    }
  });
  if (allowed.includes("set_color_layers") && manifest.color_mode !== "by_height") {
    ctx.addIssue({ code: "custom", path: ["allowed_operations"], message: "set_color_layers solo aplica con color_mode by_height." });
  }

  const { min_scale, max_scale } = manifest.constraints;
  if (min_scale !== undefined && max_scale !== undefined && min_scale > max_scale) {
    ctx.addIssue({ code: "custom", path: ["constraints", "min_scale"], message: "La escala mínima es mayor que la máxima." });
  }
});

export type Manifest = z.infer<typeof manifestSchema>;
export type ManifestInput = z.input<typeof manifestSchema>;

/** Operaciones efectivas: las declaradas o, si no hay lista, todas las que aplican al tipo. */
export function allowedOperations(manifest: Manifest): readonly OperationName[] {
  return manifest.allowed_operations ?? operationsByKind[manifest.kind];
}

/** Valores por defecto de los parámetros del manifiesto. */
export function defaultParams(manifest: Manifest): Record<string, ParamValue> {
  const result: Record<string, ParamValue> = {};
  for (const [key, def] of Object.entries(manifest.params)) {
    if (def.type === "image") continue;
    if (def.default !== undefined) result[key] = def.default;
    else if (def.type === "enum") result[key] = def.values[0] ?? "";
    else if (def.type === "number") result[key] = def.min;
    else if (def.type === "boolean") result[key] = false;
  }
  return result;
}

/** Lee un manifiesto guardado en la base. Devuelve null si está vacío (modelo sin plantillizar). */
export function parseStoredManifest(value: unknown): { manifest: Manifest | null; error: string | null } {
  if (!value || (typeof value === "object" && Object.keys(value).length === 0)) return { manifest: null, error: null };
  const parsed = manifestSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { manifest: null, error: `${issue?.path.join(".") || "manifiesto"}: ${issue?.message ?? "inválido"}` };
  }
  return { manifest: parsed.data, error: null };
}
