import Link from "next/link";

import { shopName } from "@/lib/store/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-placa text-grafito">
      <header className="border-b border-linea">
        <div className="mx-auto max-w-6xl px-5 py-3">
          <Link href="/" className="text-lg font-semibold">
            {shopName}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-12">{children}</main>
    </div>
  );
}
