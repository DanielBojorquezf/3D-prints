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

/**
 * Foto con esquinas redondeadas y, debajo, nombre y precio sobre el fondo de la sección (§5.1): sin caja ni sombra.
 * El texto hereda el color de la sección, así la misma tarjeta sirve sobre crema y sobre marino.
 */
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
  const aspect =
    size === "feature"
      ? "aspect-[4/5] lg:aspect-auto lg:min-h-[480px] lg:flex-1"
      : size === "wide"
        ? "aspect-[16/10]"
        : "aspect-[4/5]";
  const sizes =
    size === "default" ? "(min-width: 1024px) 300px, 50vw" : "(min-width: 1024px) 620px, 100vw";
  const dots = product.customizable ? swatches.slice(0, 5) : [];
  const large = size !== "default";

  return (
    <Link href={`/p/${product.slug}`} className="group flex h-full flex-col gap-3.5">
      <div className={`relative overflow-hidden rounded-panel bg-marino-2 ${aspect}`}>
        {product.image ? (
          <ProductImage
            url={product.image.url}
            alt={product.image.alt}
            sizes={sizes}
            priority={priority}
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-sm text-crema-2">Sin foto todavía</div>
        )}
        {product.customizable ? (
          <span className="absolute left-3 top-3 rounded-pill bg-crema px-3 py-1.5 text-sm font-bold leading-none text-marino">
            Personalizable
          </span>
        ) : null}
      </div>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className={`font-bold leading-snug underline-offset-4 group-hover:underline ${large ? "text-lg" : ""}`}>
            {product.name}
          </p>
          {large && product.description ? (
            <p className="mt-1 line-clamp-2 max-w-[48ch] text-sm opacity-75">{product.description}</p>
          ) : null}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm opacity-75">
            {deliveryLabel(product)}
            {dots.length > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="flex -space-x-1" aria-hidden>
                  {dots.map((dot) => (
                    <span key={dot.hex} className="size-3.5 rounded-full border border-blanco" style={{ backgroundColor: dot.hex }} />
                  ))}
                </span>
                {swatches.length} colores
              </span>
            ) : null}
          </p>
        </div>
        <p className="numeric shrink-0 text-right leading-snug">
          {product.customizable ? <span className="block text-sm opacity-75">Desde</span> : null}
          <span className={`font-bold ${large ? "text-lg" : ""}`}>{formatPesos(product.priceCents)}</span>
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
        <path d="M60 4 L52 16 H68 Z" fill="#52607A" />
        <rect x="58" y="16" width="4" height="8" fill="#52607A" />
      </svg>
      <p className="text-lg font-semibold">{title}</p>
      {body ? <p className="max-w-[52ch] text-pizarra">{body}</p> : null}
      <Link
        href={href}
        className="inline-flex h-11 items-center rounded-pill bg-naranja px-5 font-semibold text-marino hover:bg-naranja-vivo"
      >
        {action}
      </Link>
    </div>
  );
}

/**
 * Rejilla de portada: una pieza destacada de 2 × 2 y hasta 4 más alrededor.
 * Si las demás son impares, la última ocupa 2 columnas para que no quede un hueco.
 */
export function FeatureGrid({
  products,
  swatches = [],
  featureSide = "left",
  className = "",
}: {
  products: StoreProduct[];
  swatches?: Swatch[];
  featureSide?: "left" | "right";
  className?: string;
}) {
  const [feature, ...rest] = products.slice(0, 5);
  if (!feature) return null;
  const alone = rest.length === 0;
  return (
    <ul
      className={`grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-flow-dense lg:grid-cols-4 ${className}`}
    >
      <li
        className={
          alone
            ? "col-span-2 lg:col-span-4"
            : `col-span-2 lg:row-span-2 lg:row-start-1 ${featureSide === "right" ? "lg:col-start-3" : "lg:col-start-1"}`
        }
      >
        <ProductCard
          product={feature}
          size={alone ? "wide" : "feature"}
          swatches={swatches}
          priority={featureSide === "left"}
        />
      </li>
      {rest.map((product, index) => {
        const last = index === rest.length - 1;
        // 1 pieza: llena la otra mitad. 3 piezas: la última cierra la segunda fila.
        const fill =
          last && rest.length === 1 ? "feature" : last && rest.length === 3 ? "wide" : "default";
        return (
          <li
            key={product.id}
            className={
              fill === "feature"
                ? "col-span-2 lg:row-span-2"
                : fill === "wide"
                  ? "col-span-2"
                  : undefined
            }
          >
            <ProductCard product={product} size={fill} swatches={swatches} />
          </li>
        );
      })}
    </ul>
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
