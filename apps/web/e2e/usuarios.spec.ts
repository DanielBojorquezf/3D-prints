import { expect, test } from "@playwright/test";

import {
  adminClient,
  createUser,
  deleteUsers,
  mailpitUrl,
  seededOwner,
  signIn,
  uniqueEmail,
  visit,
} from "./support";

const password = "e2e-contrasena-segura";
const created: string[] = [];

test.afterAll(async () => {
  await deleteUsers(created);
});

test("una cuenta cliente no entra al admin", async ({ page }) => {
  const email = uniqueEmail("cliente");
  created.push(await createUser(email, password, "cliente"));

  await signIn(page, email, password);
  await visit(page, "/admin");
  await expect(page).toHaveURL(/\/sin-acceso/);

  await visit(page, "/admin/usuarios");
  await expect(page).toHaveURL(/\/sin-acceso/);
});

test("sin sesión, el admin manda a entrar", async ({ page }) => {
  await visit(page, "/admin/usuarios");
  await expect(page).toHaveURL(/\/login\?siguiente=%2Fadmin%2Fusuarios/);
});

test("el owner invita a Lab, y Lab ve el Lab pero no Usuarios", async ({ page, browser }) => {
  const email = uniqueEmail("lab");

  await signIn(page, seededOwner.email, seededOwner.password);
  await visit(page, "/admin/usuarios");
  const invite = page.locator("form", {
    has: page.getByRole("button", { name: "Enviar invitación" }),
  });
  await invite.getByLabel("Correo").fill(email);
  await invite.getByLabel("Nombre").fill("Lab E2E");
  await invite.getByLabel("Rol").selectOption("lab");
  await invite.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(invite.getByRole("status")).toContainText(`Invitación enviada a ${email}`);

  const admin = adminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, role")
    .eq("email", email)
    .single();
  expect(profile?.role).toBe("lab");
  created.push(profile!.id);

  await expect
    .poll(
      async () => {
        const response = await fetch(
          `${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
        );
        if (!response.ok) return 0;
        const body = (await response.json()) as { messages_count?: number };
        return body.messages_count ?? 0;
      },
      { message: "La invitación llega a Mailpit" },
    )
    .toBeGreaterThan(0);

  // Aceptar la invitación equivale a elegir contraseña; se hace con la API para no depender del enlace del correo.
  await admin.auth.admin.updateUserById(profile!.id, { password, email_confirm: true });

  const labContext = await browser.newContext();
  const labPage = await labContext.newPage();
  await signIn(labPage, email, password);

  await visit(labPage, "/admin/lab");
  await expect(labPage).toHaveURL(/\/admin\/lab/);
  await expect(labPage.getByRole("main")).toBeVisible();

  await visit(labPage, "/admin/usuarios");
  await expect(labPage).toHaveURL(/\/sin-acceso/);
  await labContext.close();
});

test("el owner no puede quitarse el rol ni desactivarse a sí mismo", async ({ page }) => {
  await signIn(page, seededOwner.email, seededOwner.password);
  await visit(page, "/admin/usuarios");

  const ownRow = page.getByRole("row").filter({ hasText: "(tú)" });
  await expect(ownRow).toHaveCount(1);
  await expect(ownRow.getByLabel("Rol")).toBeDisabled();
  await expect(ownRow.getByRole("button", { name: "Guardar rol" })).toBeDisabled();
  await expect(ownRow.getByRole("button", { name: "Desactivar" })).toBeDisabled();
  await expect(ownRow.getByRole("button", { name: "Más acciones" })).toBeDisabled();
});

test("la base rechaza dejar el negocio sin owner", async () => {
  const admin = adminClient();
  const { data: owners } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "owner")
    .eq("is_active", true);
  test.skip(
    (owners ?? []).length !== 1,
    "Hay más de un owner activo; la regla aplica solo al último.",
  );

  const ownerId = owners![0]!.id;
  const adminEmail = uniqueEmail("admin");
  created.push(await createUser(adminEmail, password, "admin"));

  const { createClient } = await import("@supabase/supabase-js");
  const asAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { error: signInError } = await asAdmin.auth.signInWithPassword({
    email: adminEmail,
    password,
  });
  expect(signInError).toBeNull();

  const demote = await asAdmin.from("profiles").update({ role: "admin" }).eq("id", ownerId);
  expect(demote.error?.message).toContain("último owner");

  const deactivate = await asAdmin.from("profiles").update({ is_active: false }).eq("id", ownerId);
  expect(deactivate.error?.message).toContain("último owner");
});
