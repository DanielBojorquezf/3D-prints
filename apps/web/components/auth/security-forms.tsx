"use client";

import { useActionState, useState, useTransition } from "react";

import {
  confirmTotpEnrollment,
  removeFactor,
  startTotpEnrollment,
  type EnrollResult,
  type SecurityState,
} from "@/app/(store)/cuenta/seguridad/actions";

const initial: SecurityState = { ok: false, message: "" };

export function TotpEnrollment({ next }: { next: string }) {
  const [enrollment, setEnrollment] = useState<EnrollResult | null>(null);
  const [starting, startTransition] = useTransition();
  const [state, action, pending] = useActionState(confirmTotpEnrollment, initial);

  if (state.ok) {
    return (
      <p role="status" className="text-sm">
        {state.message}
      </p>
    );
  }

  if (!enrollment || !enrollment.ok) {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={starting}
          onClick={() => startTransition(async () => setEnrollment(await startTotpEnrollment()))}
          className="h-11 w-fit rounded-pill bg-grafito px-5 text-blanco disabled:opacity-60"
        >
          {starting ? "Preparando código QR" : "Configurar app de autenticación"}
        </button>
        {enrollment && !enrollment.ok ? (
          <p role="alert" className="text-sm">
            {enrollment.message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-[200px_minmax(0,1fr)]">
      {/* El QR llega como data URI SVG desde Supabase Auth; next/image no aplica. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={enrollment.qrCode}
        alt="Código QR para tu app de autenticación"
        width={200}
        height={200}
        className="rounded-md border border-linea bg-blanco p-2"
      />
      <div className="flex flex-col gap-3 text-sm">
        <p>
          Escanea el código con Google Authenticator, 1Password, Authy o la app que uses. Si no
          puedes escanear, escribe esta clave:
        </p>
        <code className="break-all rounded-md bg-placa px-3 py-2 font-mono">
          {enrollment.secret}
        </code>
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="factorId" value={enrollment.factorId} />
          <input type="hidden" name="siguiente" value={next} />
          <label className="flex flex-col gap-1">
            Código de 6 números
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              className="h-11 w-48 rounded-md border border-linea bg-blanco px-3 text-base tracking-[0.3em]"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="h-11 w-fit rounded-pill bg-cobalto px-5 text-blanco disabled:opacity-60"
          >
            {pending ? "Activando" : "Activar verificación"}
          </button>
          <p role="status">{state.message}</p>
        </form>
      </div>
    </div>
  );
}

export function RemoveFactorForm({ factorId }: { factorId: string }) {
  const [state, action, pending] = useActionState(removeFactor, initial);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="factorId" value={factorId} />
      <button type="submit" disabled={pending} className="text-sm underline disabled:opacity-60">
        {pending ? "Quitando app" : "Quitar app"}
      </button>
      {state.message ? (
        <p role="status" className="max-w-xs text-right text-sm">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
