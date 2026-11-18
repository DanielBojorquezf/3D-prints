import type { Metadata } from "next";
import { Suspense } from "react";

import { GoogleButton, LoginForm } from "@/components/auth/auth-forms";
import { isGoogleEnabled } from "@/lib/auth-providers";

export const metadata: Metadata = { title: "Entrar · Impresiones", robots: { index: false } };

async function LoginOptions({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const [params, googleEnabled] = await Promise.all([searchParams, isGoogleEnabled()]);
  const next = typeof params.siguiente === "string" ? params.siguiente : "";
  return (
    <div className="flex flex-col gap-6">
      {params.aviso === "cuenta-borrada" ? (
        <p role="status" className="rounded-md bg-blanco p-3 text-sm">
          Borramos tu cuenta y tus datos de contacto. Tus pedidos anteriores quedan sin tu nombre
          para la contabilidad.
        </p>
      ) : null}
      <LoginForm next={next} linkError={params.error === "enlace"} />
      <div className="flex items-center gap-3 text-sm text-acero" aria-hidden="true">
        <span className="h-px flex-1 bg-linea" />o<span className="h-px flex-1 bg-linea" />
      </div>
      <GoogleButton next={next} enabled={googleEnabled} />
    </div>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <h1 className="display text-3xl">Entrar</h1>
      <p className="mt-2 text-acero">
        Con tu cuenta ves tus pedidos. El equipo del taller entra al panel.
      </p>
      <div className="mt-8">
        <Suspense fallback={null}>
          <LoginOptions searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
