import type { Metadata } from "next";

import { ResetRequestForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = {
  title: "Recuperar contraseña · Impresiones",
  robots: { index: false },
};

export default function RecoverPage() {
  return (
    <>
      <h1 className="display text-3xl">Recuperar contraseña</h1>
      <p className="mt-2 text-acero">Te mandamos un enlace para elegir una contraseña nueva.</p>
      <div className="mt-8">
        <ResetRequestForm />
      </div>
    </>
  );
}
