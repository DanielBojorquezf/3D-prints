"use client";

import { useState } from "react";

/** Foto de la tarjeta o del visor. Si el enlace del autor falla, lo dice en vez de quedar en blanco. */
export function ModelCover({ src, label, className = "absolute inset-0 size-full object-cover" }: { src: string; label?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flex size-full items-center justify-center p-4 text-center text-sm text-muted-foreground">
        No se pudo cargar la foto. Recarga la página; si sigue igual, el enlace del autor ya no responde.
      </span>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- portadas externas y URLs firmadas de Storage */}
      <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={className} />
      {label ? <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-xs text-white">{label}</span> : null}
    </>
  );
}
