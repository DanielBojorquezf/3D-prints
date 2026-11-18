import { roleLabels, staffRoles } from "@impresiones/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/app/(auth)/actions";
import { DeleteAccountForm } from "@/components/auth/delete-account-form";
import { AddressForm, ProfileForm } from "@/components/store/account-forms";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { deleteAddress } from "./actions";

export const metadata: Metadata = { title: "Mi cuenta · Impresiones", robots: { index: false } };

async function Account() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?siguiente=/cuenta");

  const supabase = await createClient();
  const [{ data: profile }, { data: addresses }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle(),
    supabase.from("addresses").select("*").eq("profile_id", user.id).order("created_at"),
  ]);
  const isStaff = user.role !== null && (staffRoles as readonly string[]).includes(user.role);

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:py-14">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="display text-4xl">Mi cuenta</h1>
          <p className="mt-2 text-acero">
            {user.email}
            {user.role && user.role !== "cliente" ? ` · ${roleLabels[user.role]}` : ""}
          </p>
        </div>
        <div className="flex gap-3">
          {isStaff ? (
            <Link
              href="/admin"
              className="inline-flex h-11 items-center rounded-pill bg-cobalto px-5 text-blanco"
            >
              Ir al panel
            </Link>
          ) : null}
          <form action={signOut}>
            <button type="submit" className="h-11 rounded-pill border border-linea px-5">
              Salir
            </button>
          </form>
        </div>
      </div>

      <section className="mt-10 rounded-panel bg-blanco p-5">
        <h2 className="text-xl font-semibold">Tus datos</h2>
        <div className="mt-4">
          <ProfileForm fullName={profile?.full_name ?? ""} phone={profile?.phone ?? ""} />
        </div>
      </section>

      <section className="mt-6 rounded-panel bg-blanco p-5">
        <h2 className="text-xl font-semibold">Direcciones de envío</h2>
        {addresses && addresses.length > 0 ? (
          <ul className="mt-4 divide-y divide-linea">
            {addresses.map((address) => (
              <li
                key={address.id}
                className="flex flex-wrap items-start justify-between gap-3 py-3"
              >
                <p>
                  <span className="font-semibold">{address.label}</span>
                  {address.is_default ? <span className="text-acero"> · Principal</span> : null}
                  <br />
                  <span className="text-acero">
                    {address.street} {address.ext_number}
                    {address.int_number ? ` int. ${address.int_number}` : ""},{" "}
                    {address.neighborhood}, {address.zip} {address.city}, {address.state}
                  </span>
                </p>
                <form action={deleteAddress}>
                  <input type="hidden" name="id" value={address.id} />
                  <button type="submit" className="text-sm underline">
                    Borrar dirección
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-acero">Aún no guardas direcciones.</p>
        )}
        <div className="mt-6">
          <AddressForm />
        </div>
      </section>

      <section className="mt-6 rounded-panel bg-blanco p-5">
        <h2 className="text-xl font-semibold">Pedidos</h2>
        <p className="mt-2 text-acero">Revisa el estado, el pago y la entrega de cada pedido.</p>
        <Link
          href="/cuenta/pedidos"
          className="mt-4 inline-flex h-11 items-center rounded-pill border border-linea px-5"
        >
          Ver mis pedidos
        </Link>
      </section>

      <section className="mt-6 rounded-panel bg-blanco p-5">
        <h2 className="text-xl font-semibold">Seguridad</h2>
        <p className="mt-2 text-acero">Agrega un código de tu teléfono además de la contraseña.</p>
        <Link
          href="/cuenta/seguridad"
          className="mt-4 inline-flex h-11 items-center rounded-pill border border-linea px-5"
        >
          Configurar verificación en dos pasos
        </Link>
      </section>

      {isStaff ? null : (
        <section className="mt-6 rounded-panel bg-blanco p-5">
          <h2 className="text-xl font-semibold">Borrar cuenta</h2>
          <div className="mt-4">
            <DeleteAccountForm email={user.email} />
          </div>
        </section>
      )}
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="mx-auto min-h-[60vh] max-w-4xl px-5 py-14" />}>
      <Account />
    </Suspense>
  );
}
