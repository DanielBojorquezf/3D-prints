"use client";

import { useActionState } from "react";

import { submitLead, type LeadState } from "@/app/(store)/actions";

const initial: LeadState = { ok: false, message: "" };

export function LeadForm() {
  const [state, action, pending] = useActionState(submitLead, initial);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-3 rounded-panel bg-blanco p-5">
      <label className="flex flex-col gap-1 text-sm">
        Contacto
        <input
          name="contacto"
          required
          placeholder="WhatsApp o correo"
          aria-invalid={errors.contact ? true : undefined}
          className="h-11 rounded-md border border-linea px-3"
        />
        {errors.contact ? <span className="text-acero">{errors.contact}</span> : null}
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Qué necesitas
        <textarea
          name="descripcion"
          required
          rows={4}
          placeholder="Una refacción para la perilla de la estufa, 4 cm de diámetro."
          aria-invalid={errors.description ? true : undefined}
          className="rounded-md border border-linea px-3 py-2"
        />
        {errors.description ? <span className="text-acero">{errors.description}</span> : null}
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Archivo o foto (opcional, hasta 20 MB). Un STL recibe un rango de precio al enviar.
        <input name="archivo" type="file" accept=".stl,.3mf,.step,.stp,.obj,image/*" />
        {errors.archivo ? <span className="text-acero">{errors.archivo}</span> : null}
      </label>
      <label className="sr-only" aria-hidden="true">
        Sitio web
        <input name="sitio" tabIndex={-1} autoComplete="off" />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="mt-2 inline-flex h-12 items-center justify-center rounded-pill bg-cobalto px-5 text-blanco disabled:opacity-60"
      >
        {pending ? "Enviando solicitud" : "Enviar solicitud"}
      </button>
      <p role="status" className="text-sm">
        {state.message}
      </p>
    </form>
  );
}
