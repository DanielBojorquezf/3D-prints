import type { Operation } from "@impresiones/shared";
import { describe, expect, it } from "vitest";

import { evalCases } from "./evals/cases";
import { evalStates } from "./evals/fixtures";
import { buildLabTools, type LabToolRuntime, type StagedEdit } from "./lab-tools";
import { resolveModel } from "./provider";
import { parseAiSettings } from "@impresiones/shared";

function setup(stateName: keyof typeof evalStates = "adorno") {
  const flushed: Operation[][] = [];
  const runtime: LabToolRuntime = {
    state: evalStates[stateName],
    flush: async (operations) => {
      flushed.push(operations);
      return { ok: true, draftId: `d${flushed.length}`, status: "ready", warnings: [], image: null };
    },
    quote: async (draftId) => ({ ok: true, draftId, summary: { cost_mxn: 30 } }),
  };
  const staged: StagedEdit = { operations: [], draftId: null };
  const tools = buildLabTools(runtime, staged, { generateCode: false });
  const options = { toolCallId: "t1", messages: [] } as never;
  return { tools, staged, flushed, options };
}

describe("herramientas del asistente", () => {
  it("valida contra el manifiesto antes de preparar un cambio", async () => {
    const { tools, staged, options } = setup();
    const ok = await tools.set_text.execute!({ zone: "nombre", text: "Sofía" }, options);
    expect(ok).toMatchObject({ ok: true, staged: "Cambiando texto a «Sofía»" });
    const tooLong = await tools.set_text.execute!({ zone: "nombre", text: "Fernanda Guadalupe" }, options);
    expect(tooLong).toMatchObject({ ok: false });
    expect(staged.operations).toHaveLength(1);
  });

  it("rechaza filamentos sin existencia y escalas fuera del límite", async () => {
    const { tools, staged, options } = setup();
    expect(await tools.set_part_filament.execute!({ part: "texto", filament_id: "f-dorado" }, options)).toMatchObject({ ok: false });
    expect(await tools.scale.execute!({ factor: 2 }, options)).toMatchObject({ ok: false });
    expect(await tools.scale.execute!({ factor: 2, x: 1, y: 1, z: 1 }, options)).toMatchObject({ ok: false });
    expect(staged.operations).toHaveLength(0);
  });

  it("render_preview convierte lo pendiente en un borrador y limpia la cola", async () => {
    const { tools, staged, flushed, options } = setup();
    await tools.set_text.execute!({ zone: "nombre", text: "Leo" }, options);
    await tools.scale.execute!({ factor: 1.1 }, options);
    const result = await tools.render_preview.execute!({}, options);
    expect(result).toMatchObject({ ok: true, draftId: "d1" });
    expect(flushed[0]).toHaveLength(2);
    expect(staged).toEqual({ operations: [], draftId: "d1" });
  });

  it("no expone generate_code mientras la bandera esté apagada", () => {
    const { tools } = setup();
    expect("generate_code" in tools).toBe(false);
  });
});

describe("conjunto de evaluación", () => {
  it("tiene 20 casos con id único", () => {
    expect(evalCases).toHaveLength(20);
    expect(new Set(evalCases.map((item) => item.id)).size).toBe(20);
  });
});

describe("proveedor", () => {
  it("explica qué variable falta cuando no hay llave", () => {
    const result = resolveModel(parseAiSettings({ provider: "anthropic" }), undefined, {});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("ANTHROPIC_API_KEY");
  });
});
