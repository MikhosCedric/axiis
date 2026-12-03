import type { Area, Item } from "@/domain/item";
import type { FeedPort } from "@/features/feed/commands";
import type { FeedItem } from "@/features/feed/plan";
import type { FeedData } from "@/features/feed/rows";
import { hashFeedToken } from "@/features/feed/token";

/**
 * An in-memory feed link, for the browser-test account and the Settings harness. `read` stands in for
 * `calendar_feed_items`: it answers only for the stored link, from the account's live items.
 */
export function memoryFeed(source: { items: () => Item[]; areas: () => Area[] } = { items: () => [], areas: () => [] }, now: () => Date = () => new Date()) {
  let stored: { hash: string; timeZone: string; since: Date } | null = null;
  const port: FeedPort = {
    async status() {
      return stored ? { kind: "on", since: stored.since } : { kind: "off" };
    },
    async save(hash, timeZone) {
      stored = { hash, timeZone, since: now() };
    },
    async remove() {
      stored = null;
    },
  };
  async function read(token: string): Promise<FeedData | null> {
    if (!stored || (await hashFeedToken(token)) !== stored.hash) return null;
    const names = new Map(source.areas().map((a) => [a.id, a.name]));
    const items = source
      .items()
      .filter((i) => i.type !== "note")
      .map(
        (i): FeedItem => ({
          id: i.id,
          title: i.title,
          status: i.status,
          schedule: i.schedule,
          rule: i.recurrence.kind === "series" ? i.recurrence.rule : null,
          override: i.recurrence.kind === "override" ? { seriesId: i.recurrence.seriesId, originalOn: i.recurrence.originalOn } : null,
          area: i.areaId ? (names.get(i.areaId) ?? null) : null,
        }),
      );
    return { timeZone: stored.timeZone, items };
  }
  return { port, read };
}
