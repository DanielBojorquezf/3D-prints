import { manifestSchema, type FilamentOption, type Manifest } from "@impresiones/shared";

import type { LabAiState } from "../lab-tools";

export const evalFilaments: FilamentOption[] = [
  { id: "f-blanco", name: "PLA Blanco", hex: "#F5F5F0", material: "PLA", stock_g: 640 },
  { id: "f-rojo", name: "PLA Rojo", hex: "#C53434", material: "PLA", stock_g: 420 },
  { id: "f-azul", name: "PLA Azul", hex: "#2443D6", material: "PLA", stock_g: 300 },
  { id: "f-negro", name: "PLA Negro", hex: "#1F1F1F", material: "PLA", stock_g: 800 },
  { id: "f-dorado", name: "PLA Dorado", hex: "#C9A227", material: "PLA", stock_g: 0 },
  { id: "f-gris-petg", name: "PETG Gris oscuro", hex: "#4A4F55", material: "PETG", stock_g: 500 },
];

const ornament: Manifest = manifestSchema.parse({
  schema: 1,
  kind: "parametric",
  generator: "printlab.adorno_nombre",
  units: "mm",
  color_mode: "per_part",
  parts: [
    { id: "base", label: "Base", default_filament: "f-blanco" },
    { id: "texto", label: "Texto", default_filament: "f-rojo" },
  ],
  params: {
    nombre: { type: "string", label: "Nombre", min_len: 1, max_len: 12, default: "Ana", charset: "letters_es_spaces", customer_editable: true },
    diametro: { type: "number", label: "Diámetro", min: 50, max: 120, step: 1, default: 80, unit: "mm" },
    grosor: { type: "number", label: "Grosor", min: 2, max: 6, step: 0.2, default: 3, unit: "mm" },
    forma: { type: "enum", label: "Forma", values: ["esfera", "estrella", "corazon"], default: "esfera" },
  },
  text_zones: [{ id: "nombre", part: "texto", param: "nombre", min_letter_height_mm: 6, max_chars: 12 }],
  allowed_operations: ["set_params", "set_text", "set_part_filament", "scale"],
  constraints: { max_colors: 4, min_wall_mm: 1.2, max_scale: 1.5, min_scale: 0.6 },
});

const mesh: Manifest = manifestSchema.parse({
  schema: 1,
  kind: "mesh",
  units: "mm",
  color_mode: "per_part",
  parts: [{ id: "cuerpo", label: "Cuerpo", default_filament: "f-gris-petg" }],
  text_zones: [],
  allowed_operations: ["scale", "rotate", "place_on_face", "add_text", "add_hole", "repair", "set_part_filament"],
  constraints: { max_colors: 4, min_wall_mm: 1.2, min_letter_height_mm: 5 },
});

function state(manifest: Manifest, params: LabAiState["params"], filamentMap: Record<string, string>, bboxMm: LabAiState["bboxMm"]): LabAiState {
  return {
    manifest,
    params,
    filamentMap,
    filaments: evalFilaments,
    bboxMm,
    context: { model: { name: manifest.kind === "parametric" ? "Adorno con nombre" : "Soporte de pared" }, manifest, params, filament_map: filamentMap, bbox_mm: bboxMm },
  };
}

export const evalStates = {
  adorno: state(ornament, { nombre: "Ana", diametro: 80, grosor: 3, forma: "esfera" }, { base: "f-blanco", texto: "f-rojo" }, { x: 80, y: 80, z: 6 }),
  malla: state(mesh, {}, { cuerpo: "f-gris-petg" }, { x: 120, y: 60, z: 40 }),
};

export type EvalStateName = keyof typeof evalStates;
