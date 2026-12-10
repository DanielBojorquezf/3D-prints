import Image from "next/image";

import { cn } from "@/lib/utils";
import { shopNameParts } from "@/lib/store/brand";
import mark from "@/public/brand/eje-z-craft-mark.png";

/**
 * Isotipo: el colibrí que imprime la Z. El ave es crema, así que solo se lee sobre marino:
 * en superficies claras se usa `tile`, que lo pone en una ficha marino.
 */
export function LogoMark({ className, tile = false }: { className?: string; tile?: boolean }) {
  const image = (
    <Image
      src={mark}
      alt=""
      aria-hidden
      sizes="64px"
      className={cn("h-9 w-auto shrink-0", tile ? "h-full p-[14%]" : className)}
    />
  );
  if (!tile) return image;
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-marino",
        className,
      )}
    >
      {image}
    </span>
  );
}

/** Nombre en cursiva gruesa con «Craft» en naranja, como en el logotipo. En fondo claro usa el naranja oscuro para que se lea. */
export function Wordmark({
  className,
  onLight = false,
}: {
  className?: string;
  onLight?: boolean;
}) {
  return (
    <span className={cn("font-extrabold italic tracking-[-0.02em] whitespace-nowrap", className)}>
      {shopNameParts.lead}{" "}
      <span className={onLight ? "text-naranja-oscuro" : "text-naranja"}>
        {shopNameParts.accent}
      </span>
    </span>
  );
}

/** Isotipo + nombre. `onLight` para páginas sin encabezado marino (404). */
export function Logo({
  className,
  markClassName,
  onLight = false,
}: {
  className?: string;
  markClassName?: string;
  onLight?: boolean;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5 text-lg", className)}>
      <LogoMark tile={onLight} className={markClassName} />
      <Wordmark onLight={onLight} className="truncate" />
    </span>
  );
}
