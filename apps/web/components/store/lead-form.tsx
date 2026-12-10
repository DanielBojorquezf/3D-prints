"use client";

import { useActionState } from "react";

import { submitLead, type LeadState } from "@/app/(store)/actions";

const initial: LeadState = { ok: false, message: "" };

export function LeadForm() {
  const [state, action, pending] = useActionState(submitLead, initial);
  const errors = state.fieldErrors ?? {};

  return (
    <form
      action={action}
      className="flex flex-col gap-4 rounded-panel bg-blanco p-5 text-marino md:p-6"
    >
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Contacto
        <input
          name="contacto"
          required
          placeholder="WhatsApp o correo"
          aria-invalid={errors.contact ? true : undefined}
          className="h-11 rounded-md border border-linea px-3 text-base font-normal placeholder:text-pizarra"
        />
        {errors.contact ? <span className="font-normal text-destructive">{errors.contact}</span> : null}
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Qué necesitas
        <textarea
          name="descripcion"
          required
          rows={4}
          placeholder="Una refacción para la perilla de la estufa, 4 cm de diámetro."
          aria-invalid={errors.description ? true : undefined}
          className="rounded-md border border-linea px-3 py-2 text-base font-normal placeholder:text-pizarra"
        />
        {errors.description ? (
          <span className="font-normal text-destructive">{errors.description}</span>
        ) : null}
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Archivo o foto
        <span className="font-normal text-pizarra">
          Opcional, hasta 20 MB. Un STL recibe un rango de precio al enviar.
        </span>
        <input
          name="archivo"
          type="file"
          accept=".stl,.3mf,.step,.stp,.obj,image/*"
          className="w-full min-w-0 text-sm font-normal file:mr-3 file:h-10 file:cursor-pointer file:rounded-pill file:border file:border-marino file:bg-blanco file:px-4 file:font-semibold"
        />
        {errors.archivo ? <span className="font-normal text-destructive">{errors.archivo}</span> : null}
      </label>
      <label className="sr-only" aria-hidden="true">
        Sitio web
        <input name="sitio" tabIndex={-1} autoComplete="off" />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="mt-1 inline-flex h-12 items-center justify-center rounded-pill bg-naranja px-5 font-semibold text-marino hover:bg-naranja-vivo disabled:opacity-60"
      >
        {pending ? "Enviando solicitud" : "Enviar solicitud"}
      </button>
      <p role="status" className="text-sm empty:hidden">
        {state.message}
      </p>
    </form>
  );
}
