import Link from "next/link";

import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-crema text-marino">
      <header className="bg-marino text-crema">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/" className="inline-flex min-w-0 rounded-pill">
            <Logo className="text-base sm:text-xl" markClassName="h-9 sm:h-10" />
          </Link>
          <Link href="/catalogo" className="text-crema-2 hover:text-crema">
            Ver el catálogo
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-12 md:py-16">{children}</main>
    </div>
  );
}
