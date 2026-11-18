import type { Metadata } from "next";
import Link from "next/link";

import { signOut } from "@/app/(auth)/actions";

export const metadata: Metadata = { title: "Sin acceso · Impresiones", robots: { index: false } };

export default function NoAccessPage() {
  return (
    <>
      <h1 className="display text-3xl">Sin acceso a esta sección</h1>
      <p className="mt-2 text-acero">
        Tu cuenta no tiene el rol que pide esta sección. Si trabajas en el taller, pide a un admin
        que te asigne el rol correcto.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/cuenta"
          className="inline-flex h-12 items-center rounded-pill bg-cobalto px-5 text-blanco"
        >
          Ir a mi cuenta
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex h-12 items-center rounded-pill border border-linea px-5"
          >
            Salir y entrar con otra cuenta
          </button>
        </form>
      </div>
    </>
  );
}
