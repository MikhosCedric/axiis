/**
 * The secret in a feed link: 32 random bytes (256 bits) as unpadded base64url, 43 characters. Only its SHA-256, as
 * lowercase hex, is stored; `calendar_feed_items` (migration 0017) hashes what it is given the same way.
 */

export const TOKEN_BYTES = 32;
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function newFeedToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
}

export async function hashFeedToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The path a calendar app subscribes to. */
export const feedPath = (token: string) => `/feed/${token}.ics`;

/** The token in the last segment of a feed path (`<token>.ics`), or null when it is not one. */
export function tokenFromFile(file: string): string | null {
  const match = /^([A-Za-z0-9_-]{43})\.ics$/.exec(file);
  return match ? match[1] : null;
}
