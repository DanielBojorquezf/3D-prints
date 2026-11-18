import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { RemoveFactorForm, TotpEnrollment } from "@/components/auth/security-forms";
import { getCurrentUser } from "@/lib/auth";
import { isMfaEnforced, mfaRequiredRoles } from "@/lib/mfa";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Seguridad · Impresiones", robots: { index: false } };

const when = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Mexico_City",
});

function safeNext(value: unknown) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "";
}

async function Security({
  searchParams,
}: {
  searchParams: PageProps<"/cuenta/seguridad">["searchParams"];
}) {
  const next = safeNext((await searchParams).siguiente);
  const user = await getCurrentUser();
  if (!user) redirect("/login?siguiente=/cuenta/seguridad");

  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const factors = (data?.all ?? []).filter(
    (factor) => factor.factor_type === "totp" && factor.status === "verified",
  );
  const required =
    user.role !== null && (mfaRequiredRoles as readonly string[]).includes(user.role);

  return (
    <>
      {required && factors.length === 0 ? (
        <p role="status" className="mt-6 rounded-panel bg-blanco p-4">
          {isMfaEnforced()
            ? "Tu rol necesita verificación en dos pasos para entrar al panel. Configúrala aquí y te llevamos de vuelta."
            : "Tu rol debe usar verificación en dos pasos. Configúrala ahora: en producción el panel la pide siempre."}
        </p>
      ) : null}

      <section className="mt-6 rounded-panel bg-blanco p-5">
        <h2 className="text-xl font-semibold">Verificación en dos pasos</h2>
        <p className="mt-2 text-acero">
          Además de tu contraseña, te pedimos un código de 6 números de una app de autenticación en
          tu teléfono.
        </p>

        {factors.length > 0 ? (
          <ul className="mt-4 divide-y divide-linea">
            {factors.map((factor) => (
              <li key={factor.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <p>
                  <span className="font-semibold">
                    {factor.friendly_name || "App de autenticación"}
                  </span>
                  <br />
                  <span className="text-sm text-acero">
                    Activa desde {when.format(new Date(factor.created_at))}
                  </span>
                </p>
                <RemoveFactorForm factorId={factor.id} />
              </li>
            ))}
          </ul>
        ) : null}

        {factors.length > 0 && user.aal !== "aal2" ? (
          <Link
            href={`/mfa?siguiente=${encodeURIComponent(next || "/cuenta/seguridad")}`}
            className="mt-4 inline-flex h-11 items-center rounded-pill bg-cobalto px-5 text-blanco"
          >
            Verificar código ahora
          </Link>
        ) : null}

        {factors.length === 0 ? (
          <div className="mt-6">
            <TotpEnrollment next={next} />
          </div>
        ) : null}
      </section>
    </>
  );
}

export default function SecurityPage({ searchParams }: PageProps<"/cuenta/seguridad">) {
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:py-14">
      <Link href="/cuenta" className="text-sm underline">
        Volver a mi cuenta
      </Link>
      <h1 className="display mt-4 text-4xl">Seguridad</h1>
      <Suspense fallback={<div className="min-h-[40vh]" />}>
        <Security searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
