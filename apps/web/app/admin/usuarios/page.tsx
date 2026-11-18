import { roleLabels, userRoles } from "@impresiones/shared";

import {
  ActiveForm,
  InviteForm,
  RoleForm,
  UserActionsDialog,
} from "@/components/admin/users/user-forms";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, NativeSelect, PageHeader } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/admin/ui/table";
import { managerRoles, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const when = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Mexico_City",
});

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// Sesión y datos del taller: la navegación espera la respuesta en lugar de un shell vacío.
export const instant = false;

export default async function UsersPage({ searchParams }: PageProps<"/admin/usuarios">) {
  const actor = await requireRole(managerRoles);
  const params = await searchParams;
  // Comas, paréntesis y comodines cambiarían el filtro de PostgREST; se quitan de la búsqueda.
  const q = (one(params.q) ?? "").replace(/[,()*%\\]/g, " ").trim();
  const role = one(params.rol) ?? "";
  const status = one(params.estado) ?? "";

  const supabase = await createClient();
  let query = supabase.from("profiles").select("*").order("created_at");
  if (q) query = query.or(`email.ilike.%${q}%,full_name.ilike.%${q}%`);
  if ((userRoles as readonly string[]).includes(role))
    query = query.eq("role", role as (typeof userRoles)[number]);
  if (status === "activa") query = query.eq("is_active", true);
  if (status === "desactivada") query = query.eq("is_active", false);
  const [{ data: profiles, error }, { data: authList }] = await Promise.all([
    query,
    createAdminClient().auth.admin.listUsers({ perPage: 1000 }),
  ]);
  if (error) throw new Error(`No se pudieron leer los usuarios: ${error.message}`);

  const authById = new Map(
    (authList?.users ?? []).map((user) => [
      user.id,
      {
        invitePending:
          Boolean(user.invited_at) && !user.last_sign_in_at && !user.email_confirmed_at,
        mfa: (user.factors ?? []).some((factor) => factor.status === "verified"),
        lastSignIn: user.last_sign_in_at ?? null,
      },
    ]),
  );
  const rows = (profiles ?? []).filter(
    (profile) => status !== "pendiente" || authById.get(profile.id)?.invitePending,
  );

  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Invita al equipo y asigna su rol. Owner y Admin ven todo; Lab, la biblioteca; Ventas, el catálogo y las solicitudes."
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <form className="mb-4 flex flex-wrap items-end gap-2" action="/admin/usuarios">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Buscar por nombre o correo"
              className="w-60 bg-card"
              aria-label="Buscar"
            />
            <NativeSelect name="rol" defaultValue={role} className="w-40" aria-label="Rol">
              <option value="">Todos los roles</option>
              {userRoles.map((item) => (
                <option key={item} value={item}>
                  {roleLabels[item]}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect name="estado" defaultValue={status} className="w-44" aria-label="Estado">
              <option value="">Todos los estados</option>
              <option value="activa">Activas</option>
              <option value="desactivada">Desactivadas</option>
              <option value="pendiente">Invitación pendiente</option>
            </NativeSelect>
            <Button type="submit" variant="outline">
              Filtrar
            </Button>
          </form>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Persona</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Alta</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((profile) => {
                const self = profile.id === actor.id;
                const lockedOwner = profile.role === "owner" && actor.role !== "owner";
                const auth = authById.get(profile.id);
                return (
                  <TableRow key={profile.id}>
                    <TableCell>
                      <p className="font-medium">
                        {profile.full_name || "Sin nombre"}
                        {self ? <span className="text-muted-foreground"> (tú)</span> : null}
                      </p>
                      <p className="text-xs text-muted-foreground">{profile.email}</p>
                    </TableCell>
                    <TableCell>
                      <RoleForm
                        id={profile.id}
                        role={profile.role}
                        disabled={self || lockedOwner}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {profile.is_active ? (
                          <Badge variant="success">Activa</Badge>
                        ) : (
                          <Badge variant="destructive">Desactivada</Badge>
                        )}
                        {auth?.invitePending ? (
                          <Badge variant="outline">Invitación pendiente</Badge>
                        ) : null}
                        {auth?.mfa ? <Badge variant="outline">MFA</Badge> : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {when.format(new Date(profile.created_at))}
                      {auth?.lastSignIn ? (
                        <p className="text-xs text-muted-foreground">
                          Entró {when.format(new Date(auth.lastSignIn))}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-start gap-1">
                        <ActiveForm
                          id={profile.id}
                          active={profile.is_active}
                          disabled={self || lockedOwner}
                        />
                        <UserActionsDialog
                          id={profile.id}
                          name={profile.full_name || "Sin nombre"}
                          email={profile.email ?? ""}
                          invitePending={auth?.invitePending ?? false}
                          canManage={!self && !lockedOwner}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <Card>
          <CardTitle>Invitar al equipo</CardTitle>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            Le llega un correo para elegir su contraseña.
          </p>
          <InviteForm canInviteOwner={actor.role === "owner"} />
        </Card>
      </div>
    </>
  );
}
