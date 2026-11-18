import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { defaultParams, manifestSchema, parseStoredManifest } from "./manifest";
import { validateOperations, type Operation } from "./operations";

const root = fileURLToPath(new URL("../fixtures/manifest", import.meta.url));

function fixtures(kind: "valid" | "invalid") {
  return readdirSync(join(root, kind))
    .filter((name) => name.endsWith(".json"))
    .map((name) => [name, JSON.parse(readFileSync(join(root, kind, name), "utf8")) as unknown] as const);
}

describe("fixtures compartidas con el worker", () => {
  it.each(fixtures("valid"))("acepta %s", (_name, value) => {
    const result = manifestSchema.safeParse(value);
    expect(result.success ? [] : result.error.issues).toEqual([]);
  });

  it.each(fixtures("invalid"))("rechaza %s", (_name, value) => {
    expect(manifestSchema.safeParse(value).success).toBe(false);
  });
});

describe("manifiestos sembrados por la migración 20261117000009", () => {
  const sql = readFileSync(
    fileURLToPath(new URL("../../../supabase/migrations/20261117000009_manifiestos.sql", import.meta.url)),
    "utf8",
  );
  const seeded = [...sql.matchAll(/\('([a-z-]+)', \$json\$([\s\S]*?)\$json\$::jsonb\)/g)].map(
    (match) => [match[1], JSON.parse(match[2] ?? "")] as const,
  );

  it("trae los 8 paramétricos propios", () => {
    expect(seeded.map(([slug]) => slug)).toHaveLength(8);
  });

  it.each(seeded)("%s es válido", (_slug, value) => {
    const result = manifestSchema.safeParse(value);
    expect(result.success ? [] : result.error.issues).toEqual([]);
  });
});

const adorno = manifestSchema.parse(JSON.parse(readFileSync(join(root, "valid", "adorno-nombre-spec.json"), "utf8")));
const malla = manifestSchema.parse(JSON.parse(readFileSync(join(root, "valid", "malla-por-parte.json"), "utf8")));

describe("manifiesto", () => {
  it("completa los valores por defecto", () => {
    expect(adorno.constraints.max_colors).toBe(4);
    expect(defaultParams(adorno)).toEqual({ fuente: "Archivo Black", diametro: 80, agujero_colgar: true });
  });

  it("trata un manifiesto vacío como modelo sin plantillizar", () => {
    expect(parseStoredManifest({})).toEqual({ manifest: null, error: null });
    expect(parseStoredManifest({ schema: 2 }).error).toMatch(/schema/);
  });
});

describe("validateOperations", () => {
  const filaments = [
    { id: "pla-rojo", name: "PLA Rojo", hex: "#C53434", material: "PLA", stock_g: 640 },
    { id: "pla-azul", name: "PLA Azul", hex: "#1F4FD8", material: "PLA", stock_g: 0 },
  ];
  const base = { actor: "staff" as const, params: {}, filamentMap: {}, filaments };

  const cases: { name: string; manifest: typeof adorno; ops: Operation[]; errors: RegExp[] }[] = [
    { name: "texto válido", manifest: adorno, ops: [{ op: "set_text", zone: "nombre", text: "Sofía" }], errors: [] },
    { name: "texto largo", manifest: adorno, ops: [{ op: "set_text", zone: "nombre", text: "Maximiliano Ruiz" }], errors: [/máximo para este modelo es 12/] },
    { name: "charset", manifest: adorno, ops: [{ op: "set_text", zone: "nombre", text: "Ana3" }], errors: [/solo acepta letras/] },
    { name: "número fuera de rango", manifest: adorno, ops: [{ op: "set_params", params: { diametro: 120 } }], errors: [/entre 60 y 110/] },
    { name: "paso", manifest: adorno, ops: [{ op: "set_params", params: { diametro: 62 } }], errors: [/pasos de 5/] },
    { name: "filamento sin stock", manifest: adorno, ops: [{ op: "set_part_filament", part: "texto", filament_id: "pla-azul" }], errors: [/No hay PLA Azul.*Disponibles: PLA Rojo/] },
    { name: "parte inexistente", manifest: adorno, ops: [{ op: "set_part_filament", part: "aro", filament_id: "pla-rojo" }], errors: [/no existe/] },
    { name: "operación no permitida", manifest: adorno, ops: [{ op: "add_hole", diameter_mm: 4, purpose: "hang", position: "top_center" }], errors: [/no permite/] },
    { name: "letra chica", manifest: malla, ops: [{ op: "add_text", text: "Leo", face: "front", size_mm: 4, depth_mm: 1, mode: "emboss" }], errors: [/El texto mide 4 mm de alto; el mínimo para este modelo es 5 mm/] },
    { name: "escala máxima", manifest: malla, ops: [{ op: "scale", factor: 2 }], errors: [/escala máxima/] },
  ];

  it.each(cases)("$name", ({ manifest, ops, errors }) => {
    const result = validateOperations(manifest, ops, base);
    expect(result.errors).toHaveLength(errors.length);
    errors.forEach((pattern, index) => expect(result.errors[index]).toMatch(pattern));
  });

  it("aplica el estado resultante", () => {
    const result = validateOperations(
      adorno,
      [
        { op: "set_text", zone: "nombre", text: "Sofía" },
        { op: "set_part_filament", part: "texto", filament_id: "pla-rojo" },
        { op: "scale", factor: 1.1 },
      ],
      base,
    );
    expect(result.ok).toBe(true);
    expect(result.params).toEqual({ nombre: "Sofía" });
    expect(result.filamentMap).toEqual({ texto: "pla-rojo" });
    expect(result.scale.x).toBeCloseTo(1.1);
  });

  it("bloquea lo que no cabe en 256 mm", () => {
    const result = validateOperations(malla, [{ op: "scale", factor: 1.5 }], { ...base, bboxMm: { x: 200, y: 50, z: 40 } });
    expect(result.errors[0]).toMatch(/no cabe en 256/);
  });

  it("el cliente solo cambia lo marcado como editable", () => {
    const result = validateOperations(adorno, [{ op: "set_params", params: { fuente: "Pacifico" } }], { ...base, actor: "customer" });
    expect(result.errors[0]).toMatch(/no lo puede cambiar el cliente/);
  });
});
