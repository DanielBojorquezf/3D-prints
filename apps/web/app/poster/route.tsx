import { ImageResponse } from "next/og";

import type { PrintPiece } from "@/components/store/print-stage";
import { PosterPiece, PosterPlate } from "@/lib/store/poster";

const pieces = new Set<PrintPiece>(["llavero", "adorno", "cortador"]);
const size = { width: 1200, height: 1000 };

/**
 * Póster PNG del hero: se ve antes de que cargue three.js y cuando no hay JavaScript.
 * La salida depende solo de la consulta, así que se cachea un año.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const piece = pieces.has(params.get("pieza") as PrintPiece) ? (params.get("pieza") as PrintPiece) : "llavero";
  const text = (params.get("texto") ?? "").slice(0, 14) || "Tu nombre";
  const raw = params.get("color") ?? "";
  const color = /^[0-9A-Fa-f]{6}$/.test(raw) ? `#${raw}` : "#2443D6";

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          background: "#FFFFFF",
        }}
      >
        <PosterPlate width={size.width} height={size.height} />
        <div style={{ display: "flex", marginBottom: 40 }}>
          <PosterPiece piece={piece} text={text} color={color} scale={1.85} />
        </div>
      </div>
    ),
    {
      ...size,
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    },
  );
}
