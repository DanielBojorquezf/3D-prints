"use server";

import { defaultParams, parseStoredManifest } from "@impresiones/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { labRoles, requireRole } from "@/lib/auth";
import { toJson } from "@/lib/lab/json";
import { createClient } from "@/lib/supabase/server";

export type NewModelState = { ok: boolean; message: string; fieldErrors?: Record<string, string> };

const MAX_BYTES = 200 * 1024 * 1024;
const formats = { stl: "mesh_stl", "3mf": "mesh_3mf", step: "step", stp: "step", obj: "mesh_stl" } as const;
type Format = keyof typeof formats;

function formatOf(fileName: string): Format | null {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  return extension in formats ? (extension as Format) : null;
}

function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Paso 1: URL firmada para subir directo a Storage (el archivo no pasa por el servidor). */
export async function createModelUploadUrl(input: { fileName: string; size: number }) {
  await requireRole(labRoles);
  const format = formatOf(input.fileName);
  if (!format) return { ok: false as const, message: "Sube un archivo STL, 3MF, STEP u OBJ." };
  if (input.size <= 0) return { ok: false as const, message: "El archivo está vacío." };
  if (input.size > MAX_BYTES) {
    return { ok: false as const, message: `El archivo pesa ${Math.round(input.size / 1048576)} MB; el máximo es 200 MB.` };
  }
  const base = slugify(input.fileName.replace(/\.[^.]+$/, "")) || "modelo";
  const path = `originales/${crypto.randomUUID()}/${base}.${format}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("models").createSignedUploadUrl(path);
  if (error || !data) return { ok: false as const, message: `No se pudo preparar la subida: ${error?.message ?? "sin respuesta"}.` };
  return { ok: true as const, path: data.path, token: data.token };
}

const licenseFields = z
  .object({
    license: z.enum(["own", "cc0", "cc_by", "commercial_purchased", "nc", "unknown"]),
    licenseName: z.string().trim().max(120),
    licenseUrl: z.union([z.literal(""), z.string().trim().url("El enlace de la licencia debe empezar con https://.")]),
    author: z.string().trim().max(120),
    attributionText: z.string().trim().max(300),
    sourceUrl: z.union([z.literal(""), z.string().trim().url("La URL de origen debe empezar con https://.")]),
    hasThirdPartyIp: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.license === "own") return;
    if (!value.sourceUrl) ctx.addIssue({ code: "custom", path: ["sourceUrl"], message: "Para un modelo de terceros, pega la URL de donde lo descargaste." });
    if (!value.author) ctx.addIssue({ code: "custom", path: ["author"], message: "Para un modelo de terceros, escribe el nombre del autor." });
    if (value.license === "cc_by" && !value.attributionText) {
      ctx.addIssue({ code: "custom", path: ["attributionText"], message: "CC BY exige atribución. Escribe el texto que se mostrará en la tienda." });
    }
    if (value.license === "commercial_purchased" && !value.licenseUrl) {
      ctx.addIssue({ code: "custom", path: ["licenseUrl"], message: "Para una licencia comercial comprada, pega el enlace del recibo o de la licencia." });
    }
  });

const commonFields = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del modelo.").max(120),
  tags: z
    .string()
    .trim()
    .max(300)
    .transform((value) =>
      [...new Set(value.split(",").map((tag) => slugify(tag)).filter(Boolean))].slice(0, 12),
    ),
});

function readForm(formData: FormData) {
  const text = (key: string) => String(formData.get(key) ?? "");
  return {
    name: text("name"),
    tags: text("tags"),
    license: text("license") || "own",
    licenseName: text("licenseName"),
    licenseUrl: text("licenseUrl"),
    author: text("author"),
    attributionText: text("attributionText"),
    sourceUrl: text("sourceUrl"),
    hasThirdPartyIp: formData.get("hasThirdPartyIp") === "on",
  };
}

function issuesToState(issues: z.ZodIssue[]): NewModelState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) fieldErrors[issue.path.join(".")] ??= issue.message;
  return { ok: false, message: Object.values(fieldErrors)[0] ?? "Revisa los campos marcados.", fieldErrors };
}

async function uniqueSlug(supabase: Awaited<ReturnType<typeof createClient>>, name: string) {
  const base = slugify(name) || "modelo";
  const { data } = await supabase.from("models").select("slug").like("slug", `${base}%`);
  const taken = new Set((data ?? []).map((row) => row.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

/** Paso 2: con el archivo ya en Storage, crea el modelo, la v1 y encola `analyze_mesh`. */
export async function registerUploadedModel(_prev: NewModelState, formData: FormData): Promise<NewModelState> {
  const user = await requireRole(labRoles);
  const path = String(formData.get("path") ?? "");
  const format = formatOf(path);
  if (!path.startsWith("originales/") || !format) return { ok: false, message: "Primero sube el archivo del modelo." };

  const raw = readForm(formData);
  const common = commonFields.safeParse(raw);
  const license = licenseFields.safeParse(raw);
  if (!common.success || !license.success) return issuesToState([...(common.error?.issues ?? []), ...(license.error?.issues ?? [])]);

  const supabase = await createClient();
  const folder = path.split("/").slice(0, 2).join("/");
  const { data: listed } = await supabase.storage.from("models").list(folder);
  if (!listed?.some((object) => `${folder}/${object.name}` === path)) {
    return { ok: false, message: "No encuentro el archivo en Storage. Vuelve a subirlo." };
  }

  const value = { ...common.data, ...license.data };
  const { data: model, error } = await supabase
    .from("models")
    .insert({
      name: value.name,
      slug: await uniqueSlug(supabase, value.name),
      source_type: formats[format],
      license: value.license,
      license_name: value.licenseName || null,
      license_url: value.licenseUrl || null,
      author: value.license === "own" ? value.author || "Taller" : value.author,
      attribution_text: value.attributionText || null,
      source_url: value.sourceUrl || null,
      has_third_party_ip: value.hasThirdPartyIp,
      tags: value.tags,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: `No se creó el modelo: ${error.message}` };

  const { data: version, error: versionError } = await supabase
    .from("model_versions")
    .insert({ model_id: model.id, version: 1, source_path: path, created_by: user.id, change_summary: "Archivo original subido." })
    .select("id")
    .single();
  if (versionError) return { ok: false, message: `El modelo quedó sin versión: ${versionError.message}` };

  const { error: jobError } = await supabase.from("jobs").insert({
    type: "analyze_mesh",
    payload: { model_version_id: version.id, source_path: path, source_format: format },
    model_id: model.id,
    model_version_id: version.id,
    timeout_seconds: 600,
  });
  revalidatePath("/admin/lab");
  if (jobError) return { ok: false, message: `Modelo creado, pero no se encoló el análisis: ${jobError.message}` };
  redirect(`/admin/lab/${model.id}`);
}

const parametricSchema = z.object({
  templateVersionId: z.string().uuid().optional(),
  generator: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, "Escribe el generador como módulo.función, por ejemplo printlab.llavero_nombre.")
    .optional(),
});

/** Alta paramétrica: copia el manifiesto de una plantilla existente o registra solo el generador. */
export async function createParametricModel(_prev: NewModelState, formData: FormData): Promise<NewModelState> {
  const user = await requireRole(labRoles);
  const common = commonFields.safeParse(readForm(formData));
  const choice = parametricSchema.safeParse({
    templateVersionId: formData.get("templateVersionId") || undefined,
    generator: formData.get("generator") || undefined,
  });
  if (!common.success || !choice.success) return issuesToState([...(common.error?.issues ?? []), ...(choice.error?.issues ?? [])]);
  if (!choice.data.templateVersionId && !choice.data.generator) {
    return { ok: false, message: "Elige una plantilla o escribe el nombre del generador de printlab.", fieldErrors: { generator: "Elige una plantilla o escribe el generador." } };
  }

  const supabase = await createClient();
  let manifest: Record<string, unknown> = {};
  let generator = choice.data.generator ?? "";
  if (choice.data.templateVersionId) {
    const { data: template } = await supabase.from("model_versions").select("manifest").eq("id", choice.data.templateVersionId).maybeSingle();
    const parsed = parseStoredManifest(template?.manifest);
    if (!parsed.manifest || parsed.manifest.kind !== "parametric" || !parsed.manifest.generator) {
      return { ok: false, message: "Esa plantilla no tiene un manifiesto paramétrico válido. Elige otra o escribe el generador." };
    }
    manifest = parsed.manifest;
    generator = parsed.manifest.generator;
  }

  const { data: model, error } = await supabase
    .from("models")
    .insert({
      name: common.data.name,
      slug: await uniqueSlug(supabase, common.data.name),
      source_type: "parametric",
      license: "own",
      license_name: "Diseño propio",
      author: "Taller",
      tags: common.data.tags,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: `No se creó el modelo: ${error.message}` };

  const { data: version, error: versionError } = await supabase
    .from("model_versions")
    .insert({
      model_id: model.id,
      version: 1,
      manifest: toJson(manifest),
      source_path: generator,
      created_by: user.id,
      change_summary: "Plantilla paramétrica inicial.",
    })
    .select("id")
    .single();
  if (versionError) return { ok: false, message: `El modelo quedó sin versión: ${versionError.message}` };

  const parsed = parseStoredManifest(manifest);
  const params = parsed.manifest ? defaultParams(parsed.manifest) : {};
  const { error: jobError } = await supabase.from("jobs").insert({
    type: "generate_parametric",
    payload: { model_version_id: version.id, generator, params },
    model_id: model.id,
    model_version_id: version.id,
  });
  revalidatePath("/admin/lab");
  if (jobError) return { ok: false, message: `Modelo creado, pero no se encoló la generación: ${jobError.message}` };
  redirect(`/admin/lab/${model.id}`);
}
