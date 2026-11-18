"use client";

import { roleLabels, staffRoles, userRoles, type UserRole } from "@impresiones/shared";
import { Dialog } from "radix-ui";
import { useActionState, type ReactNode } from "react";

import {
  changeRole,
  deleteUserWithoutActivity,
  forceSignOut,
  inviteUser,
  resendInvitation,
  setUserActive,
  type UserActionState,
} from "@/app/admin/usuarios/actions";
import { Button } from "@/components/admin/ui/button";
import { Label, NativeSelect } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

const initial: UserActionState = { ok: false, message: "" };

function Message({ state }: { state: UserActionState }) {
  return state.message ? (
    <p role="status" className={`text-xs ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
      {state.message}
    </p>
  ) : null;
}

export function InviteForm({ canInviteOwner }: { canInviteOwner: boolean }) {
  const [state, action, pending] = useActionState(inviteUser, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Label>
        Correo
        <Input name="email" type="email" required />
      </Label>
      <Label>
        Nombre
        <Input name="fullName" />
      </Label>
      <Label>
        Rol
        <NativeSelect name="role" defaultValue="ventas">
          {staffRoles
            .filter((role) => role !== "owner" || canInviteOwner)
            .map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
        </NativeSelect>
      </Label>
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Enviando invitación" : "Enviar invitación"}
      </Button>
      <Message state={state} />
    </form>
  );
}

export function RoleForm({
  id,
  role,
  disabled,
}: {
  id: string;
  role: UserRole;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(changeRole, initial);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <div className="flex items-center gap-2">
        <NativeSelect
          name="role"
          defaultValue={role}
          disabled={disabled}
          className="w-32"
          aria-label="Rol"
        >
          {userRoles.map((item) => (
            <option key={item} value={item}>
              {roleLabels[item]}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline" size="sm" disabled={disabled || pending}>
          Guardar rol
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

function ActionRow({
  id,
  action,
  label,
  description,
  variant = "outline",
  children,
}: {
  id: string;
  action: (state: UserActionState, formData: FormData) => Promise<UserActionState>;
  label: string;
  description: string;
  variant?: "outline" | "destructive";
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, initial);
  return (
    <form action={formAction} className="flex flex-col gap-2 border-t border-border pt-4">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-muted-foreground">{description}</p>
      {children}
      <Button type="submit" variant={variant} size="sm" disabled={pending} className="w-fit">
        {label}
      </Button>
      <Message state={state} />
    </form>
  );
}

export function UserActionsDialog({
  id,
  name,
  email,
  invitePending,
  canManage,
}: {
  id: string;
  name: string;
  email: string;
  invitePending: boolean;
  canManage: boolean;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="sm" disabled={!canManage}>
          Más acciones
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/20" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-card p-5 text-sm shadow-lg">
          <div>
            <Dialog.Title className="text-base font-semibold">{name}</Dialog.Title>
            <Dialog.Description className="text-muted-foreground">{email}</Dialog.Description>
          </div>
          {invitePending ? (
            <ActionRow
              id={id}
              action={resendInvitation}
              label="Reenviar invitación"
              description="Aún no acepta la invitación. Le mandamos otro correo para elegir su contraseña."
            />
          ) : null}
          <ActionRow
            id={id}
            action={forceSignOut}
            label="Cerrar sus sesiones"
            description="Cierra su sesión en todos sus dispositivos. Úsalo si perdió un teléfono o cambió de puesto."
          />
          <ActionRow
            id={id}
            action={deleteUserWithoutActivity}
            label="Eliminar cuenta"
            variant="destructive"
            description="Solo se elimina si no tiene actividad (bitácora, pedidos, versiones del Lab). Si la tiene, desactívala."
          >
            <Label>
              Escribe {email} para confirmar
              <Input name="confirmacion" type="email" autoComplete="off" required />
            </Label>
          </ActionRow>
          <Dialog.Close asChild>
            <Button variant="outline" size="sm" className="w-fit self-end">
              Cerrar
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ActiveForm({
  id,
  active,
  disabled,
}: {
  id: string;
  active: boolean;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(setUserActive, initial);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <Button
        type="submit"
        variant={active ? "destructive" : "outline"}
        size="sm"
        disabled={disabled || pending}
      >
        {active ? "Desactivar" : "Reactivar"}
      </Button>
      <Message state={state} />
    </form>
  );
}
