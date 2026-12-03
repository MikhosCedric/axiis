/** The word every server error line starts with, so the Vercel logs filter on it (docs/launch-checklist.md, "Monitoring"). */
export const ERROR_LINE_PREFIX = "axiis-error";

const MAX_MESSAGE = 300;

/**
 * Takes out what could identify a person or open an account, in case a library put it in its message: email
 * addresses, JWTs and long tokens (a calendar feed token, a hash), and query strings.
 */
export function scrub(text: string): string {
  return text
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[jwt]")
    .replace(/\?[^\s"']*/g, "?[query]")
    .replace(/[A-Za-z0-9_-]{32,}/g, "[token]")
    .replace(/\s+/g, " ")
    .trim();
}

type RequestInfo = { method: string };
type ContextInfo = { routePath: string; routeType: string };

/**
 * One compact JSON line for a server error that Next caught (src/instrumentation.ts). It names the route pattern
 * (`/(app)/today`, `/feed/[file]`), never the requested path, which can hold a feed token or a query; it carries no
 * headers, cookies or stack. `digest` is the "Error reference" the error page shows the reader.
 */
export function errorLine(error: unknown, request: RequestInfo, context: ContextInfo): string {
  const e = typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const name = typeof e.name === "string" ? e.name : typeof error;
  const raw = error instanceof Error ? error.message : typeof e.message === "string" ? e.message : String(error);
  const message = scrub(raw);
  return `${ERROR_LINE_PREFIX} ${JSON.stringify({
    route: context.routePath,
    type: context.routeType,
    method: request.method,
    digest: typeof e.digest === "string" ? e.digest : null,
    // A PostgREST or Postgres code (42703, PGRST205) when the error carries one.
    code: typeof e.code === "string" ? e.code.slice(0, 16) : null,
    name: scrub(name).slice(0, 60),
    message: message.length > MAX_MESSAGE ? `${message.slice(0, MAX_MESSAGE)}...` : message,
  })}`;
}
