import { createClient } from "@supabase/supabase-js";
import type { Database, UserRole } from "@impresiones/shared";
import { expect, type Page } from "@playwright/test";

export const seededOwner = {
  email: process.env.E2E_OWNER_EMAIL ?? "dueno@impresiones.local",
  password: process.env.E2E_OWNER_PASSWORD ?? "impresiones-local",
};

export const mailpitUrl = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:55324";

export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. Copia apps/web/.env.local desde `supabase status`.",
    );
  }
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.local`;
}

/** Crea una cuenta confirmada con el rol pedido. Devuelve su id para borrarla al final. */
export async function createUser(email: string, password: string, role: UserRole) {
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${role}` },
  });
  if (error || !data.user) throw new Error(`No se creó ${email}: ${error?.message}`);
  if (role !== "cliente") {
    const { error: roleError } = await admin
      .from("profiles")
      .update({ role })
      .eq("id", data.user.id);
    if (roleError) throw new Error(`No se asignó el rol ${role}: ${roleError.message}`);
  }
  return data.user.id;
}

export async function deleteUsers(ids: string[]) {
  const admin = adminClient();
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").first().fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  // En `next dev` la primera compilación de la página de destino tarda.
  await expect(page).not.toHaveURL(/\/login/, { timeout: 60_000 });
  await page.waitForLoadState("load");
}

/** Navega y reintenta si una redirección del cliente interrumpe la carga. */
export async function visit(page: Page, path: string) {
  try {
    await page.goto(path);
  } catch (error) {
    if (!String(error).includes("ERR_ABORTED")) throw error;
    await page.waitForLoadState("load");
    await page.goto(path);
  }
}
