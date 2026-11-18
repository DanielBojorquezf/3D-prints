import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createXai } from "@ai-sdk/xai";
import { aiProviderEnv, aiProviderLabels, type AiProvider, type AiSettings } from "@impresiones/shared";
import type { LanguageModel } from "ai";

export type ResolvedModel =
  | { ok: true; provider: AiProvider; modelName: string; model: LanguageModel }
  | { ok: false; provider: AiProvider; message: string };

/** Elige el modelo según `settings.ai`; la llave sale siempre del entorno del servidor. */
export function resolveModel(settings: AiSettings, provider: AiProvider = settings.provider, env: Record<string, string | undefined> = process.env): ResolvedModel {
  const envName = aiProviderEnv[provider];
  const apiKey = env[envName]?.trim();
  if (!apiKey) {
    return {
      ok: false,
      provider,
      message: `El asistente usa ${aiProviderLabels[provider]}, pero falta la llave. Agrega ${envName} a apps/web/.env.local (o a las variables de Vercel) y reinicia el servidor. También puedes cambiar de proveedor en Configuración › IA.`,
    };
  }
  const modelName = settings.providers[provider].model;
  const model =
    provider === "xai"
      ? createXai({ apiKey })(modelName)
      : provider === "anthropic"
        ? createAnthropic({ apiKey })(modelName)
        : provider === "groq"
          ? createOpenAI({ apiKey, baseURL: "https://api.groq.com/openai/v1" })(modelName)
          : createOpenAI({ apiKey })(modelName);
  return { ok: true, provider, modelName, model };
}

export function hasProviderKey(provider: AiProvider, env: Record<string, string | undefined> = process.env) {
  return Boolean(env[aiProviderEnv[provider]]?.trim());
}
