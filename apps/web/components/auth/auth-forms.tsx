"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import {
  requestPasswordReset,
  sendMagicLink,
  signIn,
  signInWithGoogle,
  signUp,
  updatePassword,
  verifyMfaChallenge,
  type AuthState,
} from "@/app/(auth)/actions";

const initial: AuthState = { message: "" };

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  error,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  error?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        aria-invalid={error ? true : undefined}
        className="h-11 rounded-md border border-linea bg-blanco px-3 text-base"
      />
      {error ? <span className="text-pizarra">{error}</span> : null}
    </label>
  );
}

function Submit({ pending, idle, busy }: { pending: boolean; idle: string; busy: string }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="mt-2 inline-flex h-12 items-center justify-center rounded-pill bg-naranja px-5 text-marino disabled:opacity-60"
    >
      {pending ? busy : idle}
    </button>
  );
}

function Status({ state }: { state: AuthState }) {
  return (
    <p role="status" className="text-sm">
      {state.message}
    </p>
  );
}

export function GoogleButton({ next, enabled }: { next: string; enabled: boolean }) {
  const [state, action, pending] = useActionState(signInWithGoogle, initial);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="siguiente" value={next} />
      <button
        type="submit"
        disabled={pending}
        aria-describedby={enabled ? undefined : "google-estado"}
        className="inline-flex h-12 items-center justify-center rounded-pill border border-linea bg-blanco px-5 disabled:opacity-60"
      >
        {pending ? "Abriendo Google" : "Entrar con Google"}
      </button>
      {enabled ? null : (
        <p id="google-estado" className="text-sm text-pizarra">
          Entrar con Google aún no está activado. Usa tu correo mientras tanto.
        </p>
      )}
      <Status state={state} />
    </form>
  );
}

export function MfaChallengeForm({ factorId, next }: { factorId: string; next: string }) {
  const [state, action, pending] = useActionState(verifyMfaChallenge, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="siguiente" value={next} />
      <label className="flex flex-col gap-1 text-sm">
        Código de 6 números
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          aria-invalid={state.fieldErrors?.code ? true : undefined}
          className="h-11 rounded-md border border-linea bg-blanco px-3 text-base tracking-[0.3em]"
        />
        {state.fieldErrors?.code ? (
          <span className="text-pizarra">{state.fieldErrors.code}</span>
        ) : null}
      </label>
      <Submit pending={pending} idle="Verificar código" busy="Verificando código" />
      <Status state={state} />
    </form>
  );
}

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [mode, setMode] = useState<"password" | "link">("password");
  const [passwordState, passwordAction, passwordPending] = useActionState(signIn, initial);
  const [linkState, linkAction, linkPending] = useActionState(sendMagicLink, initial);
  const errors = (mode === "password" ? passwordState : linkState).fieldErrors ?? {};

  return (
    <div className="flex flex-col gap-4">
      {linkError ? (
        <p className="rounded-md bg-blanco p-3 text-sm">
          El enlace venció o ya se usó. Pide uno nuevo.
        </p>
      ) : null}
      <div
        role="tablist"
        aria-label="Forma de entrar"
        className="grid grid-cols-2 gap-1 rounded-pill bg-blanco p-1 text-sm"
      >
        {(
          [
            ["password", "Con contraseña"],
            ["link", "Con enlace al correo"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={`h-10 rounded-pill ${mode === value ? "bg-marino text-blanco" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "password" ? (
        <form action={passwordAction} className="flex flex-col gap-3">
          <input type="hidden" name="siguiente" value={next} />
          <Field
            label="Correo"
            name="email"
            type="email"
            autoComplete="email"
            error={errors.email}
          />
          <Field
            label="Contraseña"
            name="password"
            type="password"
            autoComplete="current-password"
            error={errors.password}
          />
          <Submit pending={passwordPending} idle="Entrar" busy="Entrando" />
          <Status state={passwordState} />
        </form>
      ) : (
        <form action={linkAction} className="flex flex-col gap-3">
          <input type="hidden" name="siguiente" value={next} />
          <Field
            label="Correo"
            name="email"
            type="email"
            autoComplete="email"
            error={errors.email}
          />
          <Submit pending={linkPending} idle="Enviar enlace" busy="Enviando enlace" />
          <Status state={linkState} />
        </form>
      )}
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/recuperar" className="underline">
          Olvidé mi contraseña
        </Link>
        <Link href="/registro" className="underline">
          Crear cuenta
        </Link>
      </div>
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, initial);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field label="Nombre" name="fullName" autoComplete="name" error={errors.fullName} />
      <Field label="Correo" name="email" type="email" autoComplete="email" error={errors.email} />
      <Field
        label="Contraseña (8 caracteres o más)"
        name="password"
        type="password"
        autoComplete="new-password"
        error={errors.password}
      />
      <Submit pending={pending} idle="Crear cuenta" busy="Creando cuenta" />
      <Status state={state} />
      <p className="text-sm">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}

export function ResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field
        label="Correo"
        name="email"
        type="email"
        autoComplete="email"
        error={state.fieldErrors?.email}
      />
      <Submit pending={pending} idle="Enviar enlace" busy="Enviando enlace" />
      <Status state={state} />
      <Link href="/login" className="text-sm underline">
        Volver a entrar
      </Link>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initial);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field
        label="Contraseña nueva"
        name="password"
        type="password"
        autoComplete="new-password"
        error={errors.password}
      />
      <Field
        label="Repite la contraseña"
        name="confirm"
        type="password"
        autoComplete="new-password"
        error={errors.confirm}
      />
      <Submit pending={pending} idle="Guardar contraseña" busy="Guardando contraseña" />
      <Status state={state} />
    </form>
  );
}
