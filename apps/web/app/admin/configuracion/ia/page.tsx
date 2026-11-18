import { aiProviders, type AiProvider } from "@impresiones/shared";

import { AiSettingsForm } from "@/components/admin/settings/ai-form";
import { PageHeader } from "@/components/admin/ui/form-controls";
import { hasProviderKey } from "@/lib/ai/provider";
import { monthSpendUsd } from "@/lib/ai/spend";
import { managerRoles, requireRole } from "@/lib/auth";
import { getAiSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function AiSettingsPage() {
  await requireRole(managerRoles);
  const supabase = await createClient();
  const [settings, spent] = await Promise.all([getAiSettings(supabase), monthSpendUsd(supabase)]);
  const keys = Object.fromEntries(aiProviders.map((provider) => [provider, hasProviderKey(provider)])) as Record<AiProvider, boolean>;

  return (
    <>
      <PageHeader
        title="IA"
        description="El asistente del Lab y el generador de descripciones usan este proveedor. Las llaves viven solo en el servidor; aquí solo se ve si están configuradas."
      />
      <AiSettingsForm initial={settings} keys={keys} spentUsd={spent} />
    </>
  );
}
