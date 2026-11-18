"use client";

import { useActionState, useState } from "react";

import { deleteOwnAccount, type AccountState } from "@/app/(store)/cuenta/actions";

const initial: AccountState = { ok: false, message: "" };

export function DeleteAccountForm({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(deleteOwnAccount, initial);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-11 w-fit rounded-pill border border-linea px-5"
      >
        Borrar cuenta
      </button>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3" aria-describedby="borrar-explicacion">
      <p id="borrar-explicacion" className="text-sm">
        Borramos tu nombre, teléfono, correo y direcciones, y ya no podrás entrar. Los pedidos que
        hiciste se quedan sin tus datos porque los necesitamos para la contabilidad. No se puede
        deshacer.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        Escribe tu correo para confirmar: {email}
        <input
          name="confirmacion"
          type="email"
          autoComplete="off"
          required
          className="h-11 rounded-md border border-linea bg-blanco px-3"
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-pill bg-grafito px-5 text-blanco disabled:opacity-60"
        >
          {pending ? "Borrando cuenta" : "Borrar mi cuenta"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-11 rounded-pill border border-linea px-5"
        >
          Conservar mi cuenta
        </button>
      </div>
      <p role="status" className="text-sm">
        {state.message}
      </p>
    </form>
  );
}
