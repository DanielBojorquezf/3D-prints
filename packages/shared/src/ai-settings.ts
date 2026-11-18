import { z } from "zod";

/** `settings.ai`: proveedor y modelo del asistente del Lab (spec §8.6). No se fija en el código. */

export const aiProviders = ["groq", "xai", "anthropic", "openai"] as const;
export type AiProvider = (typeof aiProviders)[number];

export const aiProviderLabels: Record<AiProvider, string> = {
  groq: "Groq",
  xai: "xAI (Grok)",
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI (GPT)",
};

export const aiProviderEnv: Record<AiProvider, string> = {
  groq: "GROQ_API_KEY",
  xai: "XAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
};

const tokenPrice = z.object({
  model: z.string().trim().min(1).max(80),
  input_usd_per_mtok: z.number().min(0).max(1000),
  output_usd_per_mtok: z.number().min(0).max(1000),
});

export const aiSettingsSchema = z
  .object({
    provider: z.enum(aiProviders),
    providers: z.object({ groq: tokenPrice, xai: tokenPrice, anthropic: tokenPrice, openai: tokenPrice }),
    monthly_limit_usd: z.number().min(0).max(10_000),
    warn_at_pct: z.number().min(1).max(100),
    /** v1.1 (§8.6): `generate_code` en sandbox. Apagado hasta que exista el job `run_generated_code`. */
    generate_code_enabled: z.literal(false),
    max_steps: z.number().int().min(1).max(12),
  })
  .strict();

export type AiSettings = z.infer<typeof aiSettingsSchema>;

/** Los precios por millón de tokens son referencia; confírmalos en la página de precios de cada proveedor. */
export const defaultAiSettings: AiSettings = {
  provider: "groq",
  providers: {
    groq: { model: "qwen/qwen3.8-27b", input_usd_per_mtok: 0.3, output_usd_per_mtok: 0.6 },
    xai: { model: "grok-4.7", input_usd_per_mtok: 3, output_usd_per_mtok: 15 },
    anthropic: { model: "claude-sonnet-5-5", input_usd_per_mtok: 3, output_usd_per_mtok: 15 },
    openai: { model: "gpt-6.1-sol", input_usd_per_mtok: 2.5, output_usd_per_mtok: 10 },
  },
  monthly_limit_usd: 20,
  warn_at_pct: 80,
  generate_code_enabled: false,
  max_steps: 6,
};

export function parseAiSettings(value: unknown): AiSettings {
  const base = (typeof value === "object" && value !== null ? value : {}) as Partial<AiSettings>;
  const merged = {
    ...defaultAiSettings,
    ...base,
    providers: {
      groq: { ...defaultAiSettings.providers.groq, ...(base.providers?.groq ?? {}) },
      xai: { ...defaultAiSettings.providers.xai, ...(base.providers?.xai ?? {}) },
      anthropic: { ...defaultAiSettings.providers.anthropic, ...(base.providers?.anthropic ?? {}) },
      openai: { ...defaultAiSettings.providers.openai, ...(base.providers?.openai ?? {}) },
    },
    generate_code_enabled: false as const,
  };
  const parsed = aiSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : defaultAiSettings;
}

/** Costo en dólares de una llamada. */
export function aiCostUsd(settings: AiSettings, provider: AiProvider, inputTokens: number, outputTokens: number) {
  const price = settings.providers[provider];
  return (inputTokens * price.input_usd_per_mtok + outputTokens * price.output_usd_per_mtok) / 1_000_000;
}
