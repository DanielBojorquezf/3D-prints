import "server-only";

import type { PrintPiece } from "@/components/store/print-stage";

/**
 * Dibujo plano de la pieza para el póster del hero y las imágenes OG (Satori: solo flexbox).
 * Usa la fuente por omisión de next/og: Satori no lee el Archivo variable.
 */

export function inkFor(hex: string) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const luminance = (((value >> 16) & 255) * 299 + ((value >> 8) & 255) * 587 + (value & 255) * 114) / 1000;
  return luminance > 170 ? "#1F2733" : "#FFFFFF";
}

function shade(hex: string, factor: number) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const channel = (shift: number) => Math.round(((value >> shift) & 255) * factor);
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

const layers = "repeating-linear-gradient(180deg, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 5px, rgba(0,0,0,0.09) 5px, rgba(0,0,0,0.09) 6px)";

export function PosterPiece({ piece, text, color, scale = 1 }: { piece: PrintPiece; text: string; color: string; scale?: number }) {
  const ink = inkFor(color);
  const side = shade(color, 0.78);
  const s = (n: number) => Math.round(n * scale);

  if (piece === "adorno") {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: s(44), height: s(44), borderRadius: 999, border: `${s(10)}px solid ${side}`, marginBottom: s(-8) }} />
        <div style={{ width: s(70), height: s(30), background: side, borderRadius: s(6) }} />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: s(380),
            height: s(380),
            borderRadius: 999,
            backgroundColor: color,
            backgroundImage: layers,
            boxShadow: `inset ${s(-30)}px ${s(-36)}px 0 ${side}`,
          }}
        >
          <span style={{ color: ink, fontSize: s(text.length > 8 ? 52 : 72), fontWeight: 700 }}>{text}</span>
        </div>
      </div>
    );
  }

  if (piece === "cortador") {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: s(400),
          height: s(400),
          borderRadius: s(48),
          border: `${s(26)}px solid ${color}`,
          transform: "rotate(45deg)",
          backgroundImage: layers,
        }}
      >
        <div style={{ width: s(220), height: s(220), borderRadius: s(28), border: `${s(14)}px solid ${side}` }} />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", alignItems: "center", transform: "rotate(-8deg)" }}>
      <div style={{ width: s(150), height: s(150), borderRadius: 999, border: `${s(32)}px solid ${color}`, marginRight: s(-34) }} />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: s(460),
          height: s(230),
          borderRadius: s(54),
          backgroundColor: color,
          backgroundImage: layers,
          boxShadow: `0 ${s(18)}px 0 ${side}`,
        }}
      >
        <span style={{ color: ink, fontSize: s(text.length > 8 ? 70 : 104), fontWeight: 700, letterSpacing: -1 }}>{text}</span>
      </div>
    </div>
  );
}

/** Placa de impresión: la base fría `placa` con su textura de capas. */
export function PosterPlate({ width, height }: { width: number; height: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left: Math.round(width * 0.08),
        right: Math.round(width * 0.08),
        bottom: Math.round(height * 0.1),
        height: Math.round(height * 0.1),
        borderRadius: 999,
        backgroundColor: "#EEF1F4",
      }}
    />
  );
}
