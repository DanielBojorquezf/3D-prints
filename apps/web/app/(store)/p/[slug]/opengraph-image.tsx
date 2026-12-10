import { formatPesos } from "@impresiones/shared";
import { ImageResponse } from "next/og";

import { shopName } from "@/lib/store/brand";
import { getProductBySlug } from "@/lib/store/data";
import { pieceForSlug } from "@/lib/store/pieces";
import { PosterPiece, PosterPlate } from "@/lib/store/poster";

export const alt = `Producto impreso en 3D por ${shopName}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  const piece = pieceForSlug(slug);
  const prices = product?.variants.map((variant) => variant.priceCents) ?? [];
  const price = prices.length > 0 ? Math.min(...prices) : null;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#FBECD5", color: "#0B1B35" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600, padding: 64 }}>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700 }}>{shopName}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", fontSize: 64, fontWeight: 800, lineHeight: 1 }}>
              {product?.name ?? "Impresión 3D bajo pedido"}
            </div>
            {price !== null ? (
              <div style={{ display: "flex", fontSize: 34, color: "#52607A" }}>
                {prices.length > 1 ? `Desde ${formatPesos(price)}` : formatPesos(price)}
              </div>
            ) : null}
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "#52607A" }}>Impreso en México, bajo pedido</div>
        </div>
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 600,
            height: "100%",
            background: "#FFFFFF",
            overflow: "hidden",
          }}
        >
          <PosterPlate width={600} height={630} />
          <div style={{ display: "flex", marginBottom: 40 }}>
            <PosterPiece piece={piece ?? "llavero"} text={piece ? "Tu nombre" : shopName} color="#FB7503" scale={0.68} />
          </div>
        </div>
      </div>
    ),
    size,
  );
}
