"use client";

import { useActionState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type ActionState = { ok: boolean; message: string };
export type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;

const initial: ActionState = { ok: true, message: "" };

/** Formulario de admin que muestra el resultado de su Server Action junto al botón. */
export function ActionForm({
  action,
  children,
  className,
  confirm,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  /** Pregunta antes de enviar (acciones que no se deshacen). */
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initial);
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
      className={cn("flex flex-col gap-2", className)}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state.message ? (
        <p role="status" className={cn("text-xs", state.ok ? "text-muted-foreground" : "font-medium text-destructive")}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
