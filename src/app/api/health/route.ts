import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { checkHealth, type Health } from "@/lib/health/check";

// Public and uncached, for an uptime monitor (docs/launch-checklist.md, "Monitoring"). The proxy skips this path
// (its matcher in src/proxy.ts), so there is no session, no cookie and no auth redirect. The probes use the anon key
// with no session and read no rows; the answer names only schema objects from src/lib/health/expected-schema.ts.
export const dynamic = "force-dynamic";

const json = (body: Health) =>
  Response.json(body, {
    status: body.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });

export async function GET() {
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local";
  // The browser-test build has no Supabase behind it (playwright.config.ts points at a dead port), so it reports
  // that it skipped the probes instead of failing every run.
  if (process.env.AXIIS_E2E_BUILD === "1") return json({ ok: true, db: "skipped", schema: "skipped", version });

  const db = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return json(await checkHealth(db, { version }));
}
