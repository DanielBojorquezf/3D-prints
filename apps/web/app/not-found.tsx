import Link from "next/link";

import { FailedPrint } from "@/components/store/illustrations";
import { shopName } from "@/lib/store/brand";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[80vh] max-w-5xl items-center gap-10 px-5 py-16 md:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col items-start gap-5">
        <Link href="/" className="display text-xl">
          {shopName}
        </Link>
        <h1 className="display text-[clamp(2.5rem,6vw,4rem)] leading-[0.95]">Esta pieza no salió de la impresora</h1>
        <p className="max-w-[44ch] text-lg text-acero">
          La página no existe, el producto ya no está a la venta o la dirección cambió. Busca en el catálogo o pídenos
          una pieza a medida.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/catalogo" className="inline-flex h-12 items-center rounded-pill bg-cobalto px-6 font-semibold text-blanco hover:bg-grafito">
            Ver catálogo
          </Link>
          <Link href="/pedidos-especiales" className="inline-flex h-12 items-center rounded-pill border border-grafito px-6 font-semibold">
            Pedir una pieza a medida
          </Link>
        </div>
      </div>
      <div className="rounded-panel bg-blanco p-6">
        <FailedPrint />
      </div>
    </main>
  );
}
