import type { Metadata } from "next";
import localFont from "next/font/local";

import { shopDescriptor, shopName, shopTagline } from "@/lib/store/brand";

import "./globals.css";

/* Plus Jakarta Sans variable (OFL): una familia para la tienda y el panel. La cursiva repite la del logotipo. */
const jakarta = localFont({
  src: [
    { path: "./fonts/PlusJakartaSans-Variable.woff2", weight: "200 800", style: "normal" },
    { path: "./fonts/PlusJakartaSans-Italic-Variable.woff2", weight: "200 800", style: "italic" },
  ],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: `${shopName} · ${shopDescriptor} personalizada en México`,
    template: `%s · ${shopName}`,
  },
  description: `${shopTagline} Taller de impresión 3D en México: regalos, piezas de temporada y refacciones, hechas bajo pedido. Paga con tarjeta, OXXO o SPEI.`,
  openGraph: { siteName: shopName, locale: "es_MX", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
