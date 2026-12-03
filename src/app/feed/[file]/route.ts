import { serializeCalendar } from "@/features/feed/ics";
import { planFeed } from "@/features/feed/plan";
import { tokenFromFile } from "@/features/feed/token";
import { readFeed } from "@/lib/feed";

// A calendar app (Google, Apple, Outlook) reads /feed/<token>.ics with no session. The proxy skips /feed/ (its
// matcher in src/proxy.ts), so there is no auth redirect, no session refresh and no cookie on the answer.

const plain = (status: number, text: string) =>
  new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

const NOT_FOUND = "No calendar here. The link may have been turned off or replaced in Settings.";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const token = tokenFromFile((await params).file);
  // A malformed token never reaches the database.
  if (!token) return plain(404, NOT_FOUND);

  let feed;
  try {
    feed = await readFeed(token);
  } catch (error) {
    console.error(error);
    return plain(503, "The calendar could not be read just now. Try again in a moment.");
  }
  if (!feed) return plain(404, NOT_FOUND);

  const now = new Date();
  const body = serializeCalendar(planFeed(feed.items, { now, timeZone: feed.timeZone }), { now, name: "Axiis" });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "private, max-age=900",
      "Content-Disposition": 'inline; filename="axiis.ics"',
      // The link is the secret: keep it out of search engines and other sites' Referer headers.
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
