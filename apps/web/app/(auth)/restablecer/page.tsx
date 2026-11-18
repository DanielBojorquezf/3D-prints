import type { Metadata } from "next";

import { NewPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = {
  title: "Contraseña nueva · Impresiones",
  robots: { index: false },
};

export default function NewPasswordPage() {
  return (
    <>
      <h1 className="display text-3xl">Contraseña nueva</h1>
      <p className="mt-2 text-acero">Elige una contraseña de 8 caracteres o más.</p>
      <div className="mt-8">
        <NewPasswordForm />
      </div>
    </>
  );
}
