import { describe, expect, it } from "vitest";
import { peopleFromPayload, runReminders, type Claim, type JobPort, type SendResult } from "./job";

const now = new Date("2026-12-15T09:55:00Z");
const key = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
const device = (n: number, more = {}) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, ...key, time_zone: "UTC", clock: "24", ...more });
const item = {
  id: "10000000-0000-4000-8000-000000000001", title: "Biology", status: "open", start_at: "2026-12-15T10:00:00Z", end_at: "2026-12-15T11:00:00Z",
  scheduled_on: null, rrule: null, series_id: null, original_on: null, area: null,
};
const zone = (z: string) => z;

function setup(payload: unknown, results: Record<string, SendResult[]> = {}) {
  const taken = new Set<string>();
  const forgotten: string[] = [];
  const sent: string[] = [];
  const port: JobPort = {
    read: async () => (payload === null ? null : peopleFromPayload(payload, zone)),
    claim: async (claims: Claim[]) =>
      claims.filter((c) => {
        const name = `${c.device} ${c.key}`;
        return taken.has(name) ? false : (taken.add(name), true);
      }),
    forget: async (ids) => void forgotten.push(...ids),
  };
  const run = () =>
    runReminders(port, async (to, message) => (sent.push(`${to.endpoint.at(-1)} ${message.title}`), results[to.endpoint.at(-1)!]?.shift() ?? "sent"), now);
  return { run, sent, forgotten };
}

describe("the once-a-minute run", () => {
  it("tells every device once, however often it runs", async () => {
    const { run, sent } = setup([{ devices: [device(1), device(2)], items: [item], due: [] }]);
    expect(await run()).toEqual({ sent: 2, failed: 0, gone: 0 });
    expect(await run()).toEqual({ sent: 0, failed: 0, gone: 0 });
    expect(sent).toEqual(["1 Biology", "2 Biology"]);
  });

  it("keeps each person's items to their own devices", async () => {
    const { run, sent } = setup([
      { devices: [device(1)], items: [item], due: [] },
      { devices: [device(2)], items: [{ ...item, title: "Chemistry" }], due: [] },
    ]);
    await run();
    expect(sent.sort()).toEqual(["1 Biology", "2 Chemistry"]);
  });

  it("forgets a device that is gone, and tries a failed one once more", async () => {
    const { run, sent, forgotten } = setup([{ devices: [device(1), device(2), device(3)], items: [item], due: [] }], { 1: ["gone"], 2: ["failed"], 3: ["failed", "failed"] });
    expect(await run()).toEqual({ sent: 1, failed: 1, gone: 1 });
    expect(forgotten).toEqual([device(1).id]);
    expect(sent).toHaveLength(5);
  });

  it("is null when the database does not know the secret", async () => {
    expect(await setup(null).run()).toBeNull();
  });

  it("leaves out a malformed row or a device at any other address, and keeps the rest", () => {
    const [p] = peopleFromPayload(
      [{ devices: [device(1), device(2, { endpoint: "https://evil.example/x" }), { id: "x" }], items: [item, { id: 1 }], due: [{ title: "Essay", due_on: "2026-12-15" }, {}] }],
      zone,
    );
    expect(p.devices).toHaveLength(1);
    expect(p.items).toHaveLength(1);
    expect(p.due).toEqual([{ title: "Essay", dueOn: "2026-12-15" }]);
  });
});
