"use client";

import { formatPesos } from "@impresiones/shared";
import { RotateCcw, RotateCw } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import type { PrintPiece } from "@/components/store/print-stage";
import { addToCart } from "@/lib/store/cart";

const PrintStage = dynamic(
  () => import("@/components/store/print-stage").then((mod) => mod.PrintStage),
  { ssr: false, loading: () => null },
);

export type CustomizerOption = {
  piece: PrintPiece;
  slug: string;
  name: string;
  shortName: string;
  leadTimeDays: number;
  variants: { id: string; name: string; priceCents: number; customizable: boolean }[];
};

export type FilamentColor = { name: string; hex: string };

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function inkFor(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const luminance = (((value >> 16) & 255) * 299 + ((value >> 8) & 255) * 587 + (value & 255) * 114) / 1000;
  return luminance > 170 ? "#1F2733" : "#FFFFFF";
}

export function posterUrl(piece: PrintPiece, text: string, hex: string) {
  return `/poster?pieza=${piece}&texto=${encodeURIComponent(text)}&color=${hex.replace("#", "")}&v=2`;
}

/**
 * three.js pesa: se descarga cuando la página ya está quieta o en cuanto la persona interactúa,
 * para que el póster del servidor sea lo primero que se pinta.
 */
function useDeferredStage() {
  const [load, setLoad] = useState(false);
  useEffect(() => {
    if (load) return;
    const start = () => setLoad(true);
    const events = ["pointerdown", "keydown", "touchstart", "focusin"] as const;
    events.forEach((name) => window.addEventListener(name, start, { once: true, passive: true }));
    let idle = 0;
    const timer = window.setTimeout(() => {
      idle = window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 2000 }) : window.setTimeout(start, 0);
    }, 3500);
    return () => {
      events.forEach((name) => window.removeEventListener(name, start));
      window.clearTimeout(timer);
      if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle);
    };
  }, [load]);
  return load;
}

const MAX_TEXT = 14;

export function Customizer({
  options,
  colors,
  defaultText,
  heading,
  footnote,
  stageClassName = "h-[48vh] min-h-[280px] lg:h-[min(64vh,560px)]",
  tone = "light",
}: {
  options: CustomizerOption[];
  colors: FilamentColor[];
  defaultText: string;
  heading?: React.ReactNode;
  footnote?: React.ReactNode;
  stageClassName?: string;
  /** `studio` is the dark hero: white type, the piece stays on a white stage. */
  tone?: "light" | "studio";
}) {
  const [slug, setSlug] = useState(options[0]?.slug ?? "");
  const [text, setText] = useState(defaultText);
  const [color, setColor] = useState(colors[Math.min(2, colors.length - 1)] ?? colors[0]);
  const [variantId, setVariantId] = useState(options[0]?.variants[0]?.id ?? "");
  const [notice, setNotice] = useState("");
  const [ready, setReady] = useState(false);
  const [turn, setTurn] = useState(0);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
  const load3d = useDeferredStage();

  const muted = tone === "studio" ? "text-linea" : "text-acero";
  const option = options.find((item) => item.slug === slug) ?? options[0];
  if (!option || !color) return null;
  const variant = option.variants.find((item) => item.id === variantId) ?? option.variants[0];
  const usesText = option.variants.some((item) => item.customizable);
  const label = text.trim() || "Tu nombre";
  const textError = usesText && text.trim().length === 0 ? "Escribe al menos una letra para el nombre." : "";
  const poster = ready ? "" : posterUrl(option.piece, usesText ? defaultText || "Tu nombre" : "", (colors[Math.min(2, colors.length - 1)] ?? color).hex);

  function choose(next: CustomizerOption) {
    setSlug(next.slug);
    setVariantId(next.variants[0]?.id ?? "");
    setNotice("");
  }

  async function add() {
    if (!variant || textError) return;
    const result = await addToCart({
      variantId: variant.id,
      text: usesText ? text.trim() : undefined,
      colorName: color.name,
    });
    setNotice(
      result.ok
        ? `${option.name}${usesText ? ` con "${text.trim()}"` : ""} en ${color.name.toLowerCase()} agregado al carrito.`
        : result.message,
    );
  }

  const description = `Vista previa 3D: ${option.name.toLowerCase()} en ${color.name.toLowerCase()}${
    usesText ? ` con el texto ${label}` : ""
  }. Arrastra la pieza o usa los botones de girar.`;

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:gap-x-14">
      <div className={`contents lg:order-1 lg:flex lg:flex-col ${tone === "studio" ? "lg:gap-5" : "lg:gap-6"}`}>
        <div className="flex flex-col gap-4">{heading}</div>

      <div className={`order-2 flex flex-col gap-4 lg:order-none ${tone === "studio" ? "rounded-panel border border-carbon-3 bg-carbon-2 p-5" : ""}`}>
        <div className="flex flex-col gap-4">
          {usesText ? (
            <label className="flex max-w-md flex-col gap-1.5">
              <span className="text-sm font-semibold">Escribe un nombre</span>
              <input
                value={text}
                maxLength={MAX_TEXT}
                onChange={(event) => setText(event.target.value)}
                aria-invalid={textError ? true : undefined}
                aria-describedby="customizer-text-help"
                autoComplete="off"
                className="h-12 w-full rounded-panel border border-linea bg-blanco px-4 text-lg text-grafito"
              />
              <span id="customizer-text-help" className={`text-sm ${muted}`}>
                {textError || `${text.length} de ${MAX_TEXT} letras.`}
              </span>
            </label>
          ) : null}
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-semibold">
              Color <span className={`font-normal ${muted}`}>{color.name}</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {colors.map((filament) => {
                const selected = filament.hex === color.hex;
                return (
                  <button
                    key={filament.name}
                    type="button"
                    aria-pressed={selected}
                    aria-label={filament.name}
                    title={filament.name}
                    onClick={() => setColor(filament)}
                    className={`${tone === "studio" ? "size-9" : "size-10"} rounded-full border border-linea ring-offset-2 ${tone === "studio" ? "ring-offset-grafito" : "ring-offset-placa"} ${
                      selected ? "ring-2 ring-cobalto" : "hover:ring-2 hover:ring-linea"
                    }`}
                    style={{ backgroundColor: filament.hex }}
                  />
                );
              })}
            </div>
          </fieldset>
        </div>
        {option.variants.length > 1 ? (
          tone === "studio" ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Variante">
              {option.variants.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === variant?.id}
                  onClick={() => setVariantId(item.id)}
                  className={`h-10 rounded-pill px-4 text-sm ${
                    item.id === variant?.id ? "bg-blanco text-grafito" : "bg-white/10 text-blanco hover:bg-white/20"
                  }`}
                >
                  {item.name} · {formatPesos(item.priceCents)}
                </button>
              ))}
            </div>
          ) : (
            <label className="flex max-w-sm flex-col gap-1.5">
              <span className="text-sm font-semibold">Variante</span>
              <select
                value={variant?.id}
                onChange={(event) => setVariantId(event.target.value)}
                className="h-12 rounded-panel border border-linea bg-blanco px-4"
              >
                {option.variants.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {formatPesos(item.priceCents)}
                  </option>
                ))}
              </select>
            </label>
          )
        ) : null}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={add}
            disabled={Boolean(textError)}
            className={`inline-flex h-12 items-center rounded-pill px-6 font-semibold text-hueso disabled:opacity-50 ${
              tone === "studio" ? "bg-rojo hover:bg-rojo-vivo" : "bg-cobalto hover:bg-[#1d37b3]"
            }`}
          >
            Agregar al carrito
          </button>
          {variant ? (
            <p className="numeric">
              <span className="text-xl font-semibold">{formatPesos(variant.priceCents)}</span>
              <span className={muted}> · listo en {option.leadTimeDays} días</span>
            </p>
          ) : null}
        </div>
        <p role="status" className="max-w-[52ch] text-sm">
          {notice ? (
            <>
              {notice}{" "}
              <Link href="/carrito" className="font-semibold text-cobalto underline">
                Ver carrito
              </Link>
            </>
          ) : null}
        </p>
        {footnote}
      </div>
      </div>

      <div className={`relative order-1 overflow-hidden lg:order-2 ${tone === "studio" ? "" : "rounded-panel bg-blanco"}`}>
        {tone === "studio" ? (
          <div className="pointer-events-none absolute inset-[8%_6%_18%] bg-[radial-gradient(closest-side,rgba(185,50,42,0.38),transparent)]" aria-hidden />
        ) : null}
        <div className={`relative ${stageClassName}`} role="img" aria-label={description}>
          {poster ? (
            // eslint-disable-next-line @next/next/no-img-element -- PNG del servidor: debe verse sin JavaScript
            <img
              src={poster}
              alt=""
              fetchPriority="high"
              className="absolute inset-x-0 top-0 bottom-14 h-auto w-full object-contain p-2"
            />
          ) : null}
          {load3d ? (
            <div className={`absolute inset-x-0 top-0 bottom-14 transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}>
              <PrintStage
                name={label}
                color={color.hex}
                textColor={inkFor(color.hex)}
                piece={option.piece}
                backdrop={tone === "studio" ? "carbon" : "white"}
                reducedMotion={reducedMotion}
                turn={turn}
                onReady={() => setReady(true)}
              />
            </div>
          ) : null}
        </div>
        <div className="absolute right-3 top-3 flex gap-1">
          <button
            type="button"
            onClick={() => setTurn((value) => value - 1)}
            aria-label="Girar la pieza a la izquierda"
            className="grid size-10 place-items-center rounded-pill bg-placa text-grafito hover:bg-linea"
          >
            <RotateCcw className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setTurn((value) => value + 1)}
            aria-label="Girar la pieza a la derecha"
            className="grid size-10 place-items-center rounded-pill bg-placa text-grafito hover:bg-linea"
          >
            <RotateCw className="size-4" aria-hidden />
          </button>
        </div>
        {options.length > 1 ? (
          <div className="absolute inset-x-3 bottom-3 flex gap-2" role="group" aria-label="Pieza">
            {options.map((item) => (
              <button
                key={item.slug}
                type="button"
                aria-pressed={item.slug === option.slug}
                onClick={() => choose(item)}
                className={`h-10 flex-1 rounded-pill px-3 text-sm ${
                  item.slug === option.slug ? "bg-grafito text-blanco" : "bg-placa text-grafito hover:bg-linea"
                }`}
              >
                {item.shortName}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
