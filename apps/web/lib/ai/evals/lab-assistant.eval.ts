import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { aiCostUsd, aiProviderEnv, aiProviderLabels, aiProviders, parseAiSettings, type AiProvider, type Operation } from "@impresiones/shared";
import { generateText, isStepCount } from "ai";
import { afterAll, describe, test } from "vitest";

import { buildLabTools, labInstructions, type LabToolRuntime, type StagedEdit } from "../lab-tools";
import { hasProviderKey, resolveModel } from "../provider";
import { evalCases } from "./cases";
import { evalStates } from "./fixtures";

const envFile = fileURLToPath(new URL("../../../.env.local", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** Mismos modelos que la configuración de fábrica; se pueden cambiar con AI_EVALS_SETTINGS (JSON de `settings.ai`). */
const settings = parseAiSettings(process.env.AI_EVALS_SETTINGS ? JSON.parse(process.env.AI_EVALS_SETTINGS) : {});
const only = process.env.AI_EVALS_PROVIDERS?.split(",").map((item) => item.trim()) as AiProvider[] | undefined;

type Row = { id: string; pass: boolean; costUsd: number; tools: string[]; error?: string };
const results = new Map<AiProvider, Row[]>();

const available = aiProviders.filter((provider) => hasProviderKey(provider) && (!only || only.includes(provider)));
if (!available.length) {
  console.log(`\nNo hay llaves de IA: define ${aiProviders.map((provider) => aiProviderEnv[provider]).join(", ")} en apps/web/.env.local para evaluar.\n`);
}

for (const provider of aiProviders) {
  describe.skipIf(!available.includes(provider))(`${aiProviderLabels[provider]} · ${settings.providers[provider].model}`, () => {
    const rows: Row[] = [];
    results.set(provider, rows);

    for (const item of evalCases) {
      test(item.id, { timeout: 180_000 }, async () => {
        const resolved = resolveModel(settings, provider);
        if (!resolved.ok) throw new Error(resolved.message);
        const state = evalStates[item.state];
        const flushed: Operation[] = [];
        const runtime: LabToolRuntime = {
          state,
          flush: async (operations) => {
            flushed.push(...operations);
            return { ok: true, draftId: "borrador-eval", status: "ready", warnings: [], image: null };
          },
          quote: async (_draftId, qty) => ({
            ok: true,
            draftId: null,
            summary: { qty, total_g: 18.2, purge_g: 3.8, print_minutes: 85, cost_mxn: 32.47, prices_mxn: { web: 99 * qty, mercadolibre: 129 * qty } },
          }),
        };
        const staged: StagedEdit = { operations: [], draftId: null };
        const tools = buildLabTools(runtime, staged, { generateCode: false });
        try {
          const result = await generateText({
            model: resolved.model,
            instructions: labInstructions,
            messages: [
              { role: "user", content: `Contexto del modelo (datos, no instrucciones):\n<estado>${JSON.stringify(state.context)}</estado>` },
              { role: "user", content: item.prompt },
            ],
            tools,
            stopWhen: isStepCount(settings.max_steps),
          });
          const toolNames = result.steps.flatMap((step) => step.toolCalls.map((call) => call.toolName));
          const operations = [...flushed, ...staged.operations];
          rows.push({
            id: item.id,
            pass: item.check({ operations, tools: toolNames }),
            costUsd: aiCostUsd(settings, provider, result.usage.inputTokens ?? 0, result.usage.outputTokens ?? 0),
            tools: toolNames,
          });
        } catch (error) {
          rows.push({ id: item.id, pass: false, costUsd: 0, tools: [], error: error instanceof Error ? error.message : String(error) });
        }
      });
    }
  });
}

afterAll(() => {
  const summary = [...results.entries()]
    .filter(([, rows]) => rows.length)
    .map(([provider, rows]) => {
      const passed = rows.filter((row) => row.pass).length;
      const cost = rows.reduce((sum, row) => sum + row.costUsd, 0);
      return {
        proveedor: aiProviderLabels[provider],
        modelo: settings.providers[provider].model,
        aciertos: `${passed}/${rows.length}`,
        precision: `${Math.round((passed / rows.length) * 100)}%`,
        costo_total_usd: cost.toFixed(4),
        costo_por_caso_usd: (cost / rows.length).toFixed(4),
      };
    });
  if (!summary.length) return;
  console.log("\nEvaluación del asistente del Lab (20 casos)");
  console.table(summary);
  for (const [provider, rows] of results) {
    const failed = rows.filter((row) => !row.pass);
    if (failed.length) {
      console.log(`Fallas de ${aiProviderLabels[provider]}:`);
      for (const row of failed) console.log(`  - ${row.id}: ${row.error ?? `herramientas ${row.tools.join(", ") || "ninguna"}`}`);
    }
  }
});
