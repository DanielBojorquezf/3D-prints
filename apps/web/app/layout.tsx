import type { Metadata } from "next";
import localFont from "next/font/local";

import { shopDescriptor, shopName, shopTagline } from "@/lib/store/brand";

import "./globals.css";

const archivo = localFont({
  src: "./fonts/Archivo-Variable.ttf",
  variable: "--font-archivo",
  display: "swap",
  weight: "100 900",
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
    <html lang="es-MX" className={`${archivo.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
