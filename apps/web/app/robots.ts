import type { MetadataRoute } from "next";

import { adminFeatures } from "@/lib/admin/features";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/cuenta",
        "/carrito",
        "/checkout",
        "/pedido/",
        "/poster",
        "/api/",
        ...(adminFeatures.blog ? [] : ["/blog"]),
      ],
    },
    sitemap: new URL("/sitemap.xml", base).toString(),
  };
}
