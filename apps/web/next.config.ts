import path from "node:path";
import type { NextConfig } from "next";

import { securityHeaders } from "./lib/security/csp";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          isDev: process.env.NODE_ENV !== "production",
        }),
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",
  transpilePackages: ["@impresiones/shared"],
  experimental: {
    // Pedidos especiales aceptan STL, 3MF o fotos de hasta 20 MB.
    serverActions: { bodySizeLimit: "21mb" },
    // The dev MCP writes .next/dev/logs on every request. Turbopack watches the
    // repo root, so that log retriggers a compile and every open tab reloads.
    mcpServer: false,
  },
  images: {
    remotePatterns: [
      // Portadas de modelos de MakerWorld en la biblioteca del Lab y sus borradores.
      { protocol: "https", hostname: "makerworld.bblmw.com" },
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "http", hostname: "127.0.0.1", port: "55321", pathname: "/storage/v1/object/public/**" },
    ],
    // Supabase local sirve las fotos desde 127.0.0.1; en producción es un dominio público.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
  },
  turbopack: {
    // pnpm links dependencies from the workspace root. Turbopack must be allowed to read them.
    root: path.join(__dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
