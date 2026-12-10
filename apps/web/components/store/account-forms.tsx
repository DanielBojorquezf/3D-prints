"use client";

import { useActionState } from "react";

import { addAddress, updateOwnProfile, type AccountState } from "@/app/(store)/cuenta/actions";

const initial: AccountState = { ok: false, message: "" };
const inputClass = "h-11 rounded-md border border-linea bg-blanco px-3";

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [state, action, pending] = useActionState(updateOwnProfile, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Nombre
        <input name="fullName" defaultValue={fullName} autoComplete="name" required className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Teléfono o WhatsApp
        <input name="phone" defaultValue={phone} autoComplete="tel" className={inputClass} />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="h-11 w-fit rounded-pill bg-marino px-5 text-blanco disabled:opacity-60"
      >
        Guardar datos
      </button>
      <p role="status" className="text-sm">
        {state.message}
      </p>
    </form>
  );
}

export function AddressForm() {
  const [state, action, pending] = useActionState(addAddress, initial);
  const fields: [string, string, string?][] = [
    ["label", "Nombre de la dirección", "Casa"],
    ["street", "Calle"],
    ["extNumber", "Número exterior"],
    ["intNumber", "Número interior (opcional)"],
    ["neighborhood", "Colonia"],
    ["zip", "Código postal"],
    ["city", "Municipio o alcaldía"],
    ["state", "Estado"],
    ["references", "Referencias (opcional)"],
  ];
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {fields.map(([name, label, value]) => (
        <label key={name} className="flex flex-col gap-1 text-sm">
          {label}
          <input
            name={name}
            defaultValue={value}
            required={!label.includes("opcional")}
            inputMode={name === "zip" ? "numeric" : undefined}
            className={inputClass}
          />
        </label>
      ))}
      <div className="flex items-center gap-4 sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-pill bg-marino px-5 text-blanco disabled:opacity-60"
        >
          Guardar dirección
        </button>
        <p role="status" className="text-sm">
          {state.message}
        </p>
      </div>
    </form>
  );
}
