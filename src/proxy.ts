import { NextResponse, type NextRequest } from "next/server";
import { namesNoDay } from "@/features/day/nav";
import { namesNoMonth } from "@/features/month/model";
import { resolveAuthRedirect } from "@/lib/auth/redirect";
import { contentSecurityPolicy, newNonce } from "@/lib/csp";
import { requestHasFakeSession } from "@/lib/supabase/fake-session";
import { updateSession } from "@/lib/supabase/session";
import { turnstileSiteKey } from "@/lib/turnstile";

export async function proxy(request: NextRequest) {
  // Next reads the nonce from the request's CSP header and stamps its own scripts; the layout reads x-nonce for its inline one.
  const nonce = newNonce();
  const policy = contentSecurityPolicy(nonce, {
    development: process.env.NODE_ENV === "development",
    // Only the sign-in page carries the CAPTCHA, so only it opens Cloudflare's origin.
    turnstile: turnstileSiteKey() !== null && request.nextUrl.pathname === "/login",
    // WebKit upgrades http://localhost too, so the Firefox and WebKit browser tests serve the browser-test build with
    // E2E_PLAIN_HTTP=1. The build flag is inlined as "" in every other build, so production always upgrades.
    upgrade: process.env.NODE_ENV !== "development" && !(process.env.AXIIS_E2E_BUILD === "1" && process.env.E2E_PLAIN_HTTP === "1"),
  });
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", policy);

  const { response, isAuthenticated } = await updateSession(request);
  const target = resolveAuthRedirect({
    pathname: request.nextUrl.pathname,
    isAuthenticated: isAuthenticated || requestHasFakeSession(request),
  });
  if (target === null && (namesNoDay(request.nextUrl.pathname) || namesNoMonth(request.nextUrl.pathname))) {
    // No route answers this path, so Next renders not-found.tsx with a 404 before anything streams.
    const missing = NextResponse.rewrite(new URL("/_no-such-day", request.url), { request });
    for (const cookie of response.cookies.getAll()) missing.cookies.set(cookie);
    missing.headers.set("Content-Security-Policy", policy);
    return missing;
  }
  if (target === null) {
    response.headers.set("Content-Security-Policy", policy);
    return response;
  }

  const redirect = NextResponse.redirect(new URL(target, request.url));
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set("Content-Security-Policy", policy);
  return redirect;
}

export const config = {
  // Only real files skip the proxy: Next's static output and the exact files in public/. A dynamic route whose path ends in
  // .png or .txt (/tags/x.png) still gets the nonce policy and the session refresh. Add a new public/ file here by name.
  // The calendar feed (/feed/<token>.ics) skips it too: a calendar app has no session to refresh, and a text/calendar
  // answer needs no page policy. Its route answers 404 to anything but a live token.
  // /api/health skips it for the same reasons: an uptime monitor has no session, and the JSON answer needs no policy.
  // /api/reminders too: the database calls it once a minute with a secret of its own, checked in the route.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico$|sw\\.js$|vercel\\.svg$|feed/[^/]+\\.ics$|api/health$|api/reminders$).*)"],
};
