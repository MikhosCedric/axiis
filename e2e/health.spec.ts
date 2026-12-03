import { expect, test } from "@playwright/test";

// GET /api/health, for an uptime monitor. The browser-test build has no Supabase behind it, so the route skips its
// probes there; src/lib/health/check.test.ts covers them. This checks the route answers through the real proxy:
// signed out, uncached, with no redirect and no cookie.
test("/api/health answers JSON to a signed-out request, uncached and without a cookie", async ({ request }) => {
  const response = await request.get("/api/health", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["set-cookie"]).toBeUndefined();
  expect(await response.json()).toEqual({ ok: true, db: "skipped", schema: "skipped", version: expect.any(String) });
});
