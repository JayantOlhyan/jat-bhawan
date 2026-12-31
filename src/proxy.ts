import { createServerClient } from "@supabase/ssr";
import { hasLocale } from "next-intl";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { isAdminClaims } from "./lib/admin-account";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./lib/supabase/config";

const intl = createMiddleware(routing);

/** First path segments of the public pages under app/[locale]. */
const PAGES = new Set(["hall", "rooms", "gallery", "about", "contact", "donate", "donors", "members", "committee", "privacy", "terms", "refund", "receipt", "booking", "certificate", "news"]);

/**
 * /admin: refreshes the Supabase Auth session cookies and lets through only the
 * two admin accounts (isAdminClaims: the Google or the password account, with
 * role "admin"; checked again in the panel layout and in every admin API call). Everything else: next-intl locale routing.
 */
async function adminGate(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return response;
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const admin = isAdminClaims(data?.claims as Parameters<typeof isAdminClaims>[0]);

  if (request.nextUrl.pathname === "/admin/login") return response;
  if (!admin) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return adminGate(request);

  // Dev-only social-image template (404 in production); no locale prefix.
  if (pathname === "/og-template") return NextResponse.next();

  // A path without a language: a real page gets a permanent redirect to its Hindi page
  // (/hall → /hi/hall); anything else is answered with the 404 page at once, instead of a
  // temporary redirect that then 404s.
  const first = pathname.split("/")[1] ?? "";
  if (pathname !== "/" && !hasLocale(routing.locales, first)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${routing.defaultLocale}${pathname}`;
    return PAGES.has(first) ? NextResponse.redirect(url, 308) : NextResponse.rewrite(url);
  }

  return intl(request);
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
