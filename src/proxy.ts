import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { ADMIN_COOKIE, isValidAdminCookie } from "./lib/admin-auth";
import { isLive, SUPABASE_ANON_KEY, SUPABASE_URL } from "./lib/supabase/env";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && isLive) {
    // Refresh the Supabase session cookie; optimistic gate only. The panel
    // layout and the data gateway do the real check (admin row + 2-factor).
    let response = NextResponse.next({ request });
    const sb = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    const { data: { user } } = await sb.auth.getUser();
    const open = pathname === "/admin/login" || pathname === "/admin/reset";
    if (!user && !open) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return response;
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (pathname === "/admin/login") return NextResponse.next();
    const ok = await isValidAdminCookie(request.cookies.get(ADMIN_COOKIE)?.value);
    if (!ok) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // Dev-only social-image template (404 in production); no locale prefix.
  if (pathname === "/og-template") return NextResponse.next();

  return intl(request);
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
