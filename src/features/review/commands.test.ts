import { describe, expect, it } from "vitest";
import type { Area, AreaId, Item, LocalDate } from "@/domain/item";
import type { Rule } from "@/domain/recurrence";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import { gatherDone, gatherDueSoon, gatherInbox, gatherLeftover, gatherNextWeek, loadReview, reviewContext } from "./commands";

const d = (s: string) => s as LocalDate;
// Sunday 9 June 2030, late afternoon: the last day of a Monday-first week.
const now = new Date("2030-06-09T17:00:00Z");
const work = "00000000-0000-4000-9000-000000000001" as AreaId;
const home = "00000000-0000-4000-9000-000000000002" as AreaId;
const areas: Area[] = [
  { id: work, name: "Work", position: 1, color: "slate" },
  { id: home, name: "Home", position: 2, color: null },
];
const repo = (items: Item[]) => fakeRepo(items, areas).repo;
const ctx = reviewContext(now, "UTC");
const done = (title: string, at: string, over: Partial<Item> = {}) => makeItem({ title, status: "done", completedAt: new Date(at), ...over });

describe("reviewContext", () => {
  it("looks back on the week holding today and plans the one after, on the reader's first day", () => {
    expect([ctx.today, ctx.thisWeek[0], ctx.thisWeek[6], ctx.nextWeek[0], ctx.nextWeek[6]]).toEqual(["2030-06-09", "2030-06-03", "2030-06-09", "2030-06-10", "2030-06-16"]);
    const sunday = reviewContext(now, "UTC", 0);
    expect([sunday.thisWeek[0], sunday.nextWeek[0], sunday.nextWeek[6]]).toEqual(["2030-06-09", "2030-06-16", "2030-06-22"]);
  });

  it("reads today in the reader's zone", () => {
    expect(reviewContext(new Date("2030-06-09T23:30:00Z"), "Pacific/Auckland").today).toBe("2030-06-10");
  });
});

describe("gatherDone", () => {
  it("counts what was done since the week began, grouped by area in the areas' order, no area last", async () => {
    const data = await gatherDone(
      repo([
        done("Old", "2030-06-02T23:59:00Z", { areaId: work }),
        done("Mon", "2030-06-03T00:00:00Z", { areaId: home }),
        done("Wed", "2030-06-05T12:00:00Z", { areaId: work }),
        done("Loose", "2030-06-06T12:00:00Z"),
        done("Fri", "2030-06-07T12:00:00Z", { areaId: work }),
        makeItem({ title: "Still open", areaId: work }),
      ]),
      ctx,
    );
    expect(data.count).toBe(4);
    expect(data.full).toBe(false);
    expect(data.groups.map((g) => [g.area, g.rows.map((r) => r.title)])).toEqual([
      ["Work", ["Fri", "Wed"]],
      ["Home", ["Mon"]],
      [null, ["Loose"]],
    ]);
    expect(data.groups[0].areaColor).toBe("slate");
  });

  it("follows the week start: a Sunday-first week began today", async () => {
    const data = await gatherDone(repo([done("Sat", "2030-06-08T12:00:00Z"), done("Sun", "2030-06-09T09:00:00Z")]), reviewContext(now, "UTC", 0));
    expect(data.groups.flatMap((g) => g.rows.map((r) => r.title))).toEqual(["Sun"]);
  });

  it("is empty when nothing was done this week", async () => {
    expect(await gatherDone(repo([]), ctx)).toEqual({ groups: [], count: 0, full: false });
  });
});

describe("gatherLeftover", () => {
  it("lists open items planned for earlier days, oldest first, with the day they were planned", async () => {
    const rows = await gatherLeftover(
      repo([
        makeItem({ title: "Thursday", schedule: { kind: "day", on: d("2030-06-06") }, areaId: work }),
        makeItem({ title: "May", schedule: { kind: "timed", start: new Date("2030-05-28T09:00:00Z"), end: new Date("2030-05-28T10:00:00Z") } }),
        makeItem({ title: "Today", schedule: { kind: "day", on: d("2030-06-09") } }),
        makeItem({ title: "Done before", status: "done", schedule: { kind: "day", on: d("2030-06-04") } }),
        makeItem({ title: "Inbox" }),
      ]),
      ctx,
    );
    expect(rows.map((r) => [r.title, r.meta, r.day, r.area])).toEqual([
      ["May", "Planned Tuesday 28 May", "2030-05-28", null],
      ["Thursday", "Planned Thursday 6 June", "2030-06-06", "Work"],
    ]);
    expect(rows[0].quick).toMatchObject({ key: rows[0].id, day: "2030-05-28", series: "none" });
  });
});

describe("gatherInbox", () => {
  it("lists open items with no day, newest first, and nothing planned or done", async () => {
    const rows = await gatherInbox(
      repo([
        makeItem({ title: "Older", createdAt: new Date("2030-06-01T00:00:00Z") }),
        makeItem({ title: "Newer", createdAt: new Date("2030-06-05T00:00:00Z"), areaId: home }),
        makeItem({ title: "Planned", schedule: { kind: "day", on: d("2030-06-12") } }),
        makeItem({ title: "Ticked", status: "done", completedAt: now }),
        makeItem({ title: "A note", type: "note" }),
      ]),
      ctx,
    );
    expect(rows.map((r) => [r.title, r.area, r.day])).toEqual([
      ["Newer", "Home", null],
      ["Older", null, null],
    ]);
  });
});

describe("gatherDueSoon", () => {
  it("lists open items due within fourteen days, soonest first, a date behind us included", async () => {
    const rows = await gatherDueSoon(
      repo([
        makeItem({ title: "Day 13", dueOn: d("2030-06-22") }),
        makeItem({ title: "Day 14", dueOn: d("2030-06-23") }),
        makeItem({ title: "Tomorrow", dueOn: d("2030-06-10"), schedule: { kind: "day", on: d("2030-06-10") } }),
        makeItem({ title: "Behind", dueOn: d("2030-06-05") }),
        makeItem({ title: "Planned apart", dueOn: d("2030-06-14"), schedule: { kind: "day", on: d("2030-06-12") } }),
        makeItem({ title: "Done", dueOn: d("2030-06-11"), status: "done", completedAt: now }),
      ]),
      ctx,
    );
    expect(rows.map((r) => [r.title, r.meta])).toEqual([
      ["Behind", "Was due Wednesday 5 June"],
      ["Tomorrow", "Due tomorrow"],
      ["Planned apart", "Due Friday 14 June · Planned Wednesday 12 June"],
      ["Day 13", "Due Saturday 22 June"],
    ]);
  });
});

describe("gatherNextWeek", () => {
  const daily: Rule = { freq: "daily", interval: 1, end: { kind: "never" } };

  it("counts each day of the coming week, timed items by start, repeating ones included", async () => {
    const data = await gatherNextWeek(
      repo([
        makeItem({ title: "Any time", schedule: { kind: "day", on: d("2030-06-11") } }),
        makeItem({ title: "Late", schedule: { kind: "timed", start: new Date("2030-06-11T15:00:00Z"), end: new Date("2030-06-11T16:00:00Z") } }),
        makeItem({ title: "Early", schedule: { kind: "timed", start: new Date("2030-06-11T08:00:00Z"), end: new Date("2030-06-11T09:00:00Z") } }),
        makeItem({ title: "Done already", status: "done", schedule: { kind: "day", on: d("2030-06-12") } }),
        makeItem({ title: "This week", schedule: { kind: "day", on: d("2030-06-09") } }),
        makeItem({ title: "Week after", schedule: { kind: "day", on: d("2030-06-17") } }),
        makeItem({ title: "Stretch", schedule: { kind: "day", on: d("2030-06-14") }, recurrence: { kind: "series", rule: daily } }),
      ]),
      ctx,
    );
    expect(data.days.map((x) => [x.date, x.count])).toEqual([
      ["2030-06-10", 0],
      ["2030-06-11", 3],
      ["2030-06-12", 0],
      ["2030-06-13", 0],
      ["2030-06-14", 1],
      ["2030-06-15", 1],
      ["2030-06-16", 1],
    ]);
    expect(data.days[1].titles).toEqual(["Early", "Late", "Any time"]);
    expect(data.full).toBe(false);
  });
});

describe("loadReview", () => {
  it("reads only the step asked for", async () => {
    const r = repo([makeItem({ title: "Waiting" })]);
    expect(await loadReview(r, "finish", ctx)).toEqual({ step: "finish" });
    const inbox = await loadReview(r, "inbox", ctx);
    expect(inbox.step === "inbox" && inbox.rows.map((x) => x.title)).toEqual(["Waiting"]);
  });
});
