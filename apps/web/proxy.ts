import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { isMfaEnforced, needsMfaStepUp } from "@/lib/mfa";

const staffRoles = new Set(["owner", "admin", "lab", "ventas"]);

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = request.nextUrl.pathname;
  const needsSession = path.startsWith("/admin") || path.startsWith("/cuenta") || path === "/mfa";

  if (needsSession && !claims) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?siguiente=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  if (path.startsWith("/admin") && claims) {
    const role = typeof claims.user_role === "string" ? claims.user_role : "";
    if (!staffRoles.has(role)) {
      const url = request.nextUrl.clone();
      url.pathname = "/sin-acceso";
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (needsMfaStepUp(role, claims.aal, isMfaEnforced())) {
      const url = request.nextUrl.clone();
      url.pathname = "/mfa";
      url.search = `?siguiente=${encodeURIComponent(path + request.nextUrl.search)}`;
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/cuenta/:path*", "/mfa", "/login", "/registro", "/restablecer"],
};
