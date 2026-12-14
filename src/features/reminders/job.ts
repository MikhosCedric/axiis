import { z } from "zod";
import type { LocalDate } from "@/domain/item";
import { feedItemFromRow } from "@/features/feed/rows";
import type { FeedItem } from "@/features/feed/plan";
import type { Clock } from "@/lib/clock";
import { remindersFor, type DueItem, type Reminder } from "./due";
import type { Subscription } from "./subscription";
import { subscriptionSchema } from "./subscription";

/** The once-a-minute run: read what may be due, work it out per device, take each message once, send. */

export type Device = Subscription & { id: string; timeZone: string; clock: Clock };
export type Person = { devices: Device[]; items: FeedItem[]; due: DueItem[] };
export type Claim = { device: string; key: string };
/** `gone`: the push service no longer knows the address. `failed`: anything else that did not deliver. */
export type SendResult = "sent" | "gone" | "failed";

export type JobPort = {
  /** Null when the database does not know the job's secret. */
  read(): Promise<Person[] | null>;
  claim(claims: Claim[]): Promise<Claim[]>;
  forget(devices: string[]): Promise<void>;
};

export type Send = (to: Subscription, message: Pick<Reminder, "title" | "body" | "url" | "key">, seconds: number) => Promise<SendResult>;

const deviceSchema = subscriptionSchema.extend({ id: z.uuid(), time_zone: z.string(), clock: z.enum(["12", "24"]) });
const dueSchema = z.object({ title: z.string(), due_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const payloadSchema = z.array(z.object({ devices: z.array(z.unknown()), items: z.array(z.unknown()), due: z.array(z.unknown()) }));

/** `due_reminders`' answer. A malformed row leaves itself out, never everyone's reminders. */
export function peopleFromPayload(raw: unknown, resolveZone: (name: string) => string): Person[] {
  return payloadSchema.parse(raw).map((p) => ({
    devices: p.devices.flatMap((d) => {
      const row = deviceSchema.safeParse(d);
      if (!row.success) return [];
      const { time_zone, ...rest } = row.data;
      return [{ ...rest, timeZone: resolveZone(time_zone) }];
    }),
    items: p.items.flatMap((i) => feedItemFromRow(i) ?? []),
    due: p.due.flatMap((d) => {
      const row = dueSchema.safeParse(d);
      return row.success ? [{ title: row.data.title, dueOn: row.data.due_on as LocalDate }] : [];
    }),
  }));
}

/** How many messages are on their way at once. */
const AT_ONCE = 20;

export async function runReminders(port: JobPort, send: Send, now: Date): Promise<{ sent: number; failed: number; gone: number } | null> {
  const people = await port.read();
  if (people === null) return null;

  const ready = people.flatMap((p) =>
    p.devices.flatMap((device) =>
      remindersFor(p, { now, timeZone: device.timeZone, clock: device.clock }).map((reminder) => ({ device, reminder })),
    ),
  );
  const count = { sent: 0, failed: 0, gone: 0 };
  if (ready.length === 0) return count;

  // Taken before sending: a run that stops half way leaves a message out rather than sending it twice.
  const name = (device: string, key: string) => `${device} ${key}`;
  const taken = new Set((await port.claim(ready.map(({ device, reminder }) => ({ device: device.id, key: reminder.key })))).map((c) => name(c.device, c.key)));
  const going = ready.filter(({ device, reminder }) => taken.has(name(device.id, reminder.key)));

  const gone = new Set<string>();
  for (let i = 0; i < going.length; i += AT_ONCE) {
    await Promise.all(
      going.slice(i, i + AT_ONCE).map(async ({ device, reminder: { seconds, ...message } }) => {
        const to = { endpoint: device.endpoint, p256dh: device.p256dh, auth: device.auth };
        let result = await send(to, message, seconds);
        if (result === "failed") result = await send(to, message, seconds);
        count[result] += 1;
        if (result === "gone") gone.add(device.id);
      }),
    );
  }
  if (gone.size > 0) await port.forget([...gone]);
  return count;
}
