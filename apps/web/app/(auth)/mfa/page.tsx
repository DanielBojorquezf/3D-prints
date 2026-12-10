import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/app/(auth)/actions";
import { MfaChallengeForm } from "@/components/auth/auth-forms";
import { shopName } from "@/lib/store/brand";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Verificación en dos pasos",
  robots: { index: false },
};

function safeNext(value: unknown) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/admin";
}

async function Challenge({ searchParams }: { searchParams: PageProps<"/mfa">["searchParams"] }) {
  const next = safeNext((await searchParams).siguiente);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) redirect(`/login?siguiente=${encodeURIComponent(next)}`);
  if (claims.claims.aal === "aal2") redirect(next);

  const { data } = await supabase.auth.mfa.listFactors();
  const factor = data?.all.find(
    (item) => item.factor_type === "totp" && item.status === "verified",
  );
  if (!factor) redirect(`/cuenta/seguridad?siguiente=${encodeURIComponent(next)}`);

  return (
    <>
      <p className="mt-2 text-pizarra">
        Abre tu app de autenticación ({factor.friendly_name || shopName}) y escribe el código
        que muestra ahora.
      </p>
      <div className="mt-8">
        <MfaChallengeForm factorId={factor.id} next={next} />
      </div>
      <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/cuenta" className="underline">
          Ir a mi cuenta
        </Link>
        <form action={signOut}>
          <button type="submit" className="underline">
            Salir
          </button>
        </form>
      </div>
    </>
  );
}

export default function MfaPage({ searchParams }: PageProps<"/mfa">) {
  return (
    <>
      <h1 className="display text-3xl">Verificación en dos pasos</h1>
      <Suspense fallback={<p className="mt-2 text-pizarra">Revisando tu sesión.</p>}>
        <Challenge searchParams={searchParams} />
      </Suspense>
    </>
  );
}
