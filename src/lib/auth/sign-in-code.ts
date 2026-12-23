/**
 * Moving a sign-in from the browser to an app on a phone's Home Screen. The emailed link opens in the browser, but the
 * app that asked for it keeps the other half (the PKCE verifier) in its own cookies. So the browser shows the code and
 * the person pastes it into the app. On any other device the code is worth nothing.
 */

const CODE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FLOW = /^[0-9a-f]{32}$/i;
const TOKEN_HASH = /^[A-Za-z0-9_-]{20,200}$/;

/** Supabase's name for which of several sign-ins in flight a link belongs to. */
export const FLOW_PARAM = "sb_flow_id";

export type SignInCode = { code: string; flow: string | null };

/** The parts of a callback address, or null when they are not a code Supabase made. */
export function readCode(code: string | null | undefined, flow: string | null | undefined): SignInCode | null {
  if (!code || !CODE.test(code)) return null;
  return { code, flow: flow && FLOW.test(flow) ? flow : null };
}

/** One piece of text to copy. */
export const writeCode = ({ code, flow }: SignInCode): string => (flow ? `${code}.${flow}` : code);

/** What was pasted: the code from our page, the address of that page, or the link from the email itself. */
export function readPasted(text: string): SignInCode | { tokenHash: string } | null {
  const pasted = text.trim();
  if (!/^https?:\/\//i.test(pasted)) {
    const [code, flow, ...rest] = pasted.split(".");
    return rest.length === 0 ? readCode(code, flow) : null;
  }
  if (!URL.canParse(pasted)) return null;
  const { pathname, searchParams } = new URL(pasted);
  const token = searchParams.get("token");
  if (pathname.endsWith("/auth/v1/verify") && token && TOKEN_HASH.test(token)) return { tokenHash: token };
  return readCode(searchParams.get("code"), searchParams.get(FLOW_PARAM) ?? searchParams.get("flow"));
}
