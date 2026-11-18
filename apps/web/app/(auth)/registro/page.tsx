import type { Metadata } from "next";
import { Suspense } from "react";

import { GoogleButton, SignupForm } from "@/components/auth/auth-forms";
import { isGoogleEnabled } from "@/lib/auth-providers";

export const metadata: Metadata = { title: "Crear cuenta · Impresiones", robots: { index: false } };

async function GoogleSignup() {
  return <GoogleButton next="/cuenta" enabled={await isGoogleEnabled()} />;
}

export default function SignupPage() {
  return (
    <>
      <h1 className="display text-3xl">Crear cuenta</h1>
      <p className="mt-2 text-acero">Guarda tus direcciones y sigue tus pedidos.</p>
      <div className="mt-8 flex flex-col gap-6">
        <SignupForm />
        <Suspense fallback={null}>
          <GoogleSignup />
        </Suspense>
      </div>
    </>
  );
}
