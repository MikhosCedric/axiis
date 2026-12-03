import { devHarnessEnabled } from "@/lib/dev-harness";

export const LOGIN_PATH = "/login";

/** Exact paths a stranger or a crawler may reach without a session. */
const PUBLIC_PATHS: ReadonlySet<string> = new Set([
  "/",
  LOGIN_PATH,
  "/privacy",
  "/terms",
  "/help",
  "/changelog",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  "/icon.svg",
  // Generated images: link previews and the home-screen icon are fetched before anyone signs in.
  "/opengraph-image",
  "/apple-icon",
  // The uptime monitor's check. The proxy matcher skips it already; this keeps it open if the matcher changes.
  "/api/health",
]);

/** Paths that must stay reachable without a session. Static assets and Next internals are excluded by the proxy matcher instead. */
function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_PATHS.has(pathname) ||
    pathname === "/auth" ||
    pathname.startsWith("/pwa-icon/") ||
    pathname.startsWith("/auth/") ||
    // The calendar feed: a calendar app reads it with no session, and the secret in the path is the access check.
    // The proxy matcher skips it already; this keeps it open if the matcher changes.
    /^\/feed\/[^/]+\.ics$/.test(pathname) ||
    // Dev harness pages render fixtures only, and never exist in a normal production build.
    (devHarnessEnabled() && (pathname === "/dev" || pathname.startsWith("/dev/")))
  );
}

/** Returns the path to redirect to, or `null` to let the request through. */
export function resolveAuthRedirect({
  pathname,
  isAuthenticated,
}: {
  pathname: string;
  isAuthenticated: boolean;
}): string | null {
  if (isAuthenticated) return pathname === LOGIN_PATH ? "/" : null;
  if (isPublicPath(pathname)) return null;
  return `${LOGIN_PATH}?next=${encodeURIComponent(pathname)}`;
}
