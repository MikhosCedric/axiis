import { createHash, timingSafeEqual } from "node:crypto";
import { runReminders } from "@/features/reminders/job";
import { reminderJobSecret } from "@/lib/reminders/env";
import { pushSender } from "@/lib/reminders/push";
import { supabaseJobPort } from "@/lib/reminders/supabase";

// Once a minute pg_cron posts here with the job's secret (docs/phone-reminders.md). The proxy skips this path (its
// matcher in src/proxy.ts): no session, no cookie. The answer holds counts only, never whose or what.
export const dynamic = "force-dynamic";
export const maxDuration = 50;

const json = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export async function POST(request: Request) {
  const secret = reminderJobSecret();
  const send = pushSender();
  if (!secret || !send) return json(503, { ok: false, error: "Reminders are not set up here." });

  const given = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!same(given, secret)) return json(401, { ok: false });

  try {
    const result = await runReminders(supabaseJobPort(secret), send, new Date());
    if (result === null) return json(503, { ok: false, error: "The database does not know this secret." });
    return json(200, { ok: true, ...result });
  } catch (error) {
    console.error(error);
    return json(503, { ok: false });
  }
}
