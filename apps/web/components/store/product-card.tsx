import { formatPesos } from "@impresiones/shared";
import Image from "next/image";
import Link from "next/link";

import type { StoreProduct } from "@/lib/store/data";

export type Swatch = { name: string; hex: string };

export function ProductImage({
  url,
  alt,
  sizes,
  priority = false,
  className = "object-cover",
}: {
  url: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={url}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={url.endsWith(".svg")}
      className={className}
    />
  );
}

export function deliveryLabel(product: Pick<StoreProduct, "fulfillment" | "leadTimeDays">) {
  if (product.fulfillment === "stock") return "Listo para entregar";
  if (product.leadTimeDays <= 0) return "Se imprime hoy";
  return `Listo en ${product.leadTimeDays} ${product.leadTimeDays === 1 ? "día" : "días"}`;
}

function Badge({ children, tone = "light" }: { children: React.ReactNode; tone?: "light" | "dark" }) {
  return (
    <span
      className={`rounded-pill px-2.5 py-1 text-sm font-semibold leading-none ${
        tone === "dark" ? "bg-grafito text-blanco" : "bg-blanco/95 text-grafito"
      }`}
    >
      {children}
    </span>
  );
}

export function ProductCard({
  product,
  size = "default",
  swatches = [],
  priority = false,
}: {
  product: StoreProduct;
  size?: "default" | "wide" | "feature";
  swatches?: Swatch[];
  priority?: boolean;
}) {
  const aspect = size === "feature" ? "aspect-[4/5] lg:aspect-auto lg:h-full lg:min-h-[480px]" : size === "wide" ? "aspect-[16/10]" : "aspect-[4/5]";
  const sizes =
    size === "default" ? "(min-width: 1024px) 300px, 50vw" : "(min-width: 1024px) 620px, 100vw";
  const dots = product.customizable ? swatches.slice(0, 5) : [];

  return (
    <Link href={`/p/${product.slug}`} className="group flex h-full flex-col overflow-hidden rounded-panel bg-carbon-2 text-hueso">
      <div className={`relative overflow-hidden bg-carbon ${aspect}`}>
        {product.image ? (
          <ProductImage
            url={product.image.url}
            alt={product.image.alt}
            sizes={sizes}
            priority={priority}
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-sm text-hueso-2">Sin foto todavía</div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.customizable ? <Badge tone="dark">Personalizable</Badge> : null}
          <Badge>{deliveryLabel(product)}</Badge>
        </div>
      </div>
      <div className="mt-auto flex items-start justify-between gap-3 border-t border-carbon-3 px-4 py-4">
        <div className="min-w-0">
          <p className={`font-semibold group-hover:underline ${size === "default" ? "" : "text-lg"}`}>{product.name}</p>
          {product.description ? (
            <p className="mt-1 line-clamp-2 max-w-[48ch] text-sm text-hueso-2">{product.description}</p>
          ) : null}
          {dots.length > 0 ? (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-hueso-2">
              <span className="flex -space-x-1" aria-hidden>
                {dots.map((dot) => (
                  <span key={dot.hex} className="size-4 rounded-full border border-blanco" style={{ backgroundColor: dot.hex }} />
                ))}
              </span>
              {swatches.length} colores
            </p>
          ) : null}
          <p className="mt-2 text-sm font-semibold text-rojo-vivo">Ver pieza</p>
        </div>
        <p className="numeric shrink-0 text-right">
          {product.customizable ? <span className="block text-sm text-hueso-2">Desde</span> : null}
          <span className="font-semibold">{formatPesos(product.priceCents)}</span>
        </p>
      </div>
    </Link>
  );
}

export function EmptyState({
  title,
  body,
  href = "/catalogo",
  action = "Ver todo el catálogo",
}: {
  title: string;
  body?: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="mt-8 flex flex-col items-start gap-3 rounded-panel bg-blanco p-8">
      <svg viewBox="0 0 120 60" className="h-12 w-24 text-linea" aria-hidden>
        <rect x="4" y="50" width="112" height="6" rx="3" fill="currentColor" />
        <rect x="40" y="38" width="40" height="4" rx="2" fill="currentColor" />
        <rect x="44" y="30" width="32" height="4" rx="2" fill="currentColor" opacity="0.7" />
        <path d="M60 4 L52 16 H68 Z" fill="#5E6A78" />
        <rect x="58" y="16" width="4" height="8" fill="#5E6A78" />
      </svg>
      <p className="text-lg font-semibold">{title}</p>
      {body ? <p className="max-w-[52ch] text-acero">{body}</p> : null}
      <Link href={href} className="inline-flex h-11 items-center rounded-pill bg-cobalto px-5 font-semibold text-blanco hover:bg-grafito">
        {action}
      </Link>
    </div>
  );
}

/** Rejilla asimétrica (§5.1): los destacados ocupan 2 columnas; los demás, 1. */
export function ProductGrid({
  products,
  swatches = [],
  emptyTitle = "Aún no hay productos en esta categoría.",
  emptyBody,
  asymmetric = false,
}: {
  products: StoreProduct[];
  swatches?: Swatch[];
  emptyTitle?: string;
  emptyBody?: string;
  asymmetric?: boolean;
}) {
  if (products.length === 0) {
    return <EmptyState title={emptyTitle} body={emptyBody} />;
  }
  return (
    <ul className="mt-8 grid grid-flow-dense grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
      {products.map((product, index) => {
        const wide = asymmetric && product.isFeatured;
        return (
          <li key={product.id} className={wide ? "col-span-2" : undefined}>
            <ProductCard product={product} size={wide ? "wide" : "default"} swatches={swatches} priority={index < 2} />
          </li>
        );
      })}
    </ul>
  );
}
