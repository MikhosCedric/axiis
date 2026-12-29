import type { Area, Item, ItemId, LocalDate } from "@/domain/item";
import type { ExportTable, PageReader } from "@/features/account/export";
import { bodyText, type DocNode } from "@/features/notes/doc";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import { memoryDeletionPort } from "@/lib/account/fake";
import { memoryFeed } from "@/lib/feed/fake";
import { memoryDevices } from "@/lib/reminders/fake";
import { fakeRestoreRepo } from "@/lib/restore/fake";
import { fakeAreasRepo } from "@/lib/areas/fake";
import { recurrenceToColumns, scheduleToColumns } from "@/lib/items/mappers";
import { fakeNotesRepo, type NotesStore } from "@/lib/notes/fake";
import type { LinkId } from "@/lib/notes/repo";
import { fakeGoalsRepo } from "@/lib/goals/fake";
import { fakeTemplatesRepo } from "@/lib/templates/fake";
import { fakeTimetableRepo } from "@/lib/timetable/fake";
import { SHOWCASE_AREAS, SHOWCASE_LINKS, SHOWCASE_PINS, SHOWCASE_TAGS, showcaseGoals, showcaseItems, showcaseTimetable } from "./showcase";
import {
  addDays,
  instantAt,
  localMinutes,
  toLocalDate,
  utcMidnight,
} from "@/lib/dates";

// Loaded only through getFakeAccount in ./fake-session, which a production build drops.

const id = (n: number) =>
  `e2e00000-0000-4000-8000-${String(n).padStart(12, "0")}` as ItemId;
const created = new Date("2026-10-01T09:00:00Z");

const gardenBody: DocNode = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Lift the dahlias before the first frost." },
      ],
    },
  ],
};

function fixtures(): Item[] {
  return [
    makeItem({ id: id(1), title: "Renew passport", createdAt: created }),
    makeItem({
      id: id(2),
      type: "checklist",
      title: "Packing for Lisbon",
      createdAt: created,
    }),
    makeItem({
      id: id(3),
      title: "Passport",
      parentId: id(2),
      status: "done",
      position: 0,
      createdAt: created,
    }),
    makeItem({
      id: id(4),
      title: "Adapter plug",
      parentId: id(2),
      position: 1,
      createdAt: created,
    }),
    // Dated far from any real "today", so the Due page's groups hold whenever the tests run.
    makeItem({
      id: id(6),
      title: "File the tax form",
      schedule: { kind: "day", on: "2020-01-10" as LocalDate },
      dueOn: "2020-01-15" as LocalDate,
      createdAt: created,
    }),
    makeItem({
      id: id(7),
      title: "Renew the lease",
      schedule: { kind: "day", on: "2099-05-20" as LocalDate },
      dueOn: "2099-06-01" as LocalDate,
      createdAt: created,
    }),
    // Planned for a day long past and still open, for the strip on Today.
    makeItem({
      id: id(8),
      title: "Return the library books",
      schedule: { kind: "day", on: "2020-02-03" as LocalDate },
      createdAt: created,
    }),
    makeItem({
      id: id(5),
      type: "note",
      title: "Garden through the winter",
      body: gardenBody,
      createdAt: created,
      updatedAt: created,
    }),
  ];
}

/** One item two days ahead of the real today, inside the calendar feed's window whenever the tests run, and a note it must leave out. */
function feedFixtures(now: Date): Item[] {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const day = addDays(toLocalDate(now, zone), 2);
  return [
    makeItem({
      id: id(401),
      title: "Feed check, timed",
      schedule: {
        kind: "timed",
        start: instantAt(day, 600, zone),
        end: instantAt(day, 660, zone),
      },
      createdAt: created,
    }),
    makeItem({
      id: id(402),
      type: "note",
      title: "Private note",
      body: gardenBody,
      createdAt: created,
    }),
  ];
}

/** For e2e/countdowns.spec.ts: a task due 12 days ahead of the real today, an event 3 days ahead, a task with no date and a note. */
function countdownsFixtures(now: Date): Item[] {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = toLocalDate(now, zone);
  const make = (n: number, over: Partial<Item>) => makeItem({ id: id(500 + n), createdAt: created, updatedAt: created, ...over });
  return [
    make(1, { title: "Chemistry exam", dueOn: addDays(today, 12) }),
    make(2, {
      type: "event",
      title: "Flight to Cebu",
      schedule: { kind: "timed", start: instantAt(addDays(today, 3), 600, zone), end: instantAt(addDays(today, 3), 660, zone) },
    }),
    make(3, { title: "Read a paper" }),
    make(4, { type: "note", title: "Reading list" }),
  ];
}

/** The year the Year test opens: this one, in the machine's own zone, which the browser takes too. */
function yearOfNow(now: Date): string {
  return toLocalDate(now, Intl.DateTimeFormat().resolvedOptions().timeZone).slice(0, 4);
}

/**
 * For the Year test, in this year: three items on 10 March (one done), six on 11 March, one done on 12 March, and a
 * task due today with no day (the test pins it as a countdown). The term and a goal are seeded too.
 */
function yearFixtures(now: Date): Item[] {
  const y = yearOfNow(now);
  const make = (n: number, over: Partial<Item>) => makeItem({ id: id(600 + n), createdAt: created, updatedAt: created, ...over });
  const on = (md: string) => ({ kind: "day", on: `${y}-${md}` as LocalDate }) as const;
  const done = { status: "done", completedAt: created } as const;
  return [
    make(1, { title: "Seed order", schedule: on("03-10") }),
    make(2, { title: "Pay the rent", schedule: on("03-10"), ...done }),
    make(3, { title: "Call the plumber", schedule: on("03-10") }),
    ...Array.from({ length: 6 }, (_, i) => make(10 + i, { title: `Busy day ${i + 1}`, schedule: on("03-11") })),
    make(20, { title: "Return the library books", schedule: on("03-12"), ...done }),
    // Due today, the one day of this year a new pin is always ahead of.
    make(30, { title: "Chemistry exam", dueOn: toLocalDate(now, Intl.DateTimeFormat().resolvedOptions().timeZone) }),
  ];
}

const areaDay = "2099-05-20" as LocalDate;

/** Items in areas, for the area colour test, on a day no real "today" meets. The other accounts' items have no area. */
function areaFixtures(areas: Area[]): Item[] {
  const [work, home] = areas;
  return [
    makeItem({
      id: id(21),
      title: "Draft the budget",
      areaId: work.id,
      schedule: {
        kind: "timed",
        start: new Date(`${areaDay}T10:00:00Z`),
        end: new Date(`${areaDay}T11:30:00Z`),
      },
      createdAt: created,
    }),
    makeItem({
      id: id(22),
      title: "Water the ferns",
      areaId: home.id,
      schedule: { kind: "day", on: areaDay },
      createdAt: created,
    }),
    makeItem({
      id: id(23),
      title: "Sort the receipts",
      areaId: work.id,
      createdAt: created,
    }),
  ];
}

/**
 * A busy week around the real today, in the server's own zone (the browser's, on one machine), for the orientation
 * tests and for looking at a full day by hand: events and tasks on the Score, one happening now, some done, a few
 * waiting, left over, past due and repeating.
 */
function busyFixtures(areas: Area[], now: Date): Item[] {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = toLocalDate(now, zone);
  const [work, home, health] = areas.map((a) => a.id);
  const at = (date: LocalDate, hh: number, mm = 0) =>
    instantAt(date, hh * 60 + mm, zone);
  const timed = (
    date: LocalDate,
    from: [number, number],
    to: [number, number],
  ) =>
    ({
      kind: "timed",
      start: at(date, ...from),
      end: at(date, ...to),
    }) as const;
  const day = (on: LocalDate) => ({ kind: "day", on }) as const;
  const doneAt = (d: Date) => ({ status: "done" as const, completedAt: d });
  const quarter = Math.floor(localMinutes(now, today, zone) / 15) * 15;
  const live = {
    kind: "timed",
    start: instantAt(today, Math.max(0, quarter - 15), zone),
    end: instantAt(today, Math.min(1440, quarter + 45), zone),
  } as const;
  const make = (n: number, over: Partial<Item>) =>
    makeItem({
      id: id(100 + n),
      createdAt: created,
      updatedAt: created,
      ...over,
    });
  return [
    make(1, {
      title: "Morning run",
      areaId: health,
      schedule: timed(today, [7, 0], [7, 45]),
      ...doneAt(at(today, 7, 50)),
    }),
    make(2, {
      type: "event",
      title: "Standup",
      areaId: work,
      schedule: timed(addDays(today, -14), [9, 30], [9, 45]),
      recurrence: {
        kind: "series",
        rule: {
          freq: "weekly",
          interval: 1,
          byDay: standupDays(today),
          end: { kind: "never" },
        },
      },
    }),
    make(3, {
      title: "Write the Q4 plan",
      areaId: work,
      schedule: timed(today, [10, 0], [11, 30]),
      ...doneAt(at(today, 11, 20)),
    }),
    make(4, {
      type: "event",
      title: "Dentist",
      areaId: health,
      schedule: timed(today, [12, 30], [13, 15]),
    }),
    make(5, { title: "Focus block", areaId: work, schedule: live }),
    make(6, {
      type: "event",
      title: "Design sync",
      areaId: work,
      schedule: timed(today, [16, 0], [17, 0]),
    }),
    make(7, {
      title: "Call the plumber",
      areaId: home,
      schedule: timed(today, [18, 0], [18, 15]),
    }),
    make(8, {
      title: "Send the invoice",
      areaId: work,
      schedule: day(today),
      dueOn: today,
    }),
    make(9, {
      type: "checklist",
      title: "Groceries",
      areaId: home,
      schedule: day(today),
    }),
    make(10, {
      title: "Milk",
      parentId: id(109),
      position: 0,
      ...doneAt(at(today, 8, 0)),
    }),
    make(11, { title: "Eggs", parentId: id(109), position: 1 }),
    make(12, { title: "Coffee", parentId: id(109), position: 2 }),
    make(13, {
      title: "Water the plants",
      areaId: home,
      schedule: day(today),
      ...doneAt(at(today, 8, 10)),
    }),
    make(14, {
      title: "Book flights to Lisbon",
      schedule: { kind: "unscheduled" },
    }),
    make(15, {
      title: "Read the lease",
      areaId: home,
      schedule: { kind: "unscheduled" },
    }),
    make(16, {
      title: "Pick a birthday gift",
      schedule: { kind: "unscheduled" },
      dueOn: addDays(today, 4),
    }),
    make(17, {
      title: "Return the library books",
      areaId: home,
      schedule: day(addDays(today, -3)),
    }),
    make(18, {
      title: "File the expense report",
      areaId: work,
      schedule: day(addDays(today, -2)),
      dueOn: addDays(today, -1),
    }),
    make(19, {
      type: "event",
      title: "Yoga",
      areaId: health,
      schedule: timed(addDays(today, 1), [18, 30], [19, 30]),
    }),
    make(20, {
      title: "Prepare the board deck",
      areaId: work,
      schedule: day(addDays(today, 2)),
      dueOn: addDays(today, 3),
    }),
    make(21, {
      type: "event",
      title: "Dinner with Sam",
      areaId: home,
      schedule: timed(addDays(today, 3), [19, 0], [21, 0]),
    }),
    make(22, {
      title: "Renew the car insurance",
      areaId: home,
      schedule: day(addDays(today, 5)),
      dueOn: addDays(today, 9),
    }),
    make(23, {
      type: "checklist",
      title: "Packing for Lisbon",
      schedule: { kind: "unscheduled" },
    }),
    make(24, { title: "Passport", parentId: id(123), position: 0 }),
    make(25, { title: "Adapter plug", parentId: id(123), position: 1 }),
    make(26, { type: "note", title: "Q4 plan notes", body: gardenBody }),
  ];
}

/**
 * A fixed week far from any real today (Monday 11 to Sunday 17 March 2030, times in UTC), for e2e/signed-in-flows.spec.ts:
 * blocks to drag on the Day and the Week, a waiting task for the detail panel, a note to edit and one tag.
 */
function flowsFixtures(): Item[] {
  const timed = (date: string, from: string, to: string) =>
    ({
      kind: "timed",
      start: new Date(`${date}T${from}:00Z`),
      end: new Date(`${date}T${to}:00Z`),
    }) as const;
  const make = (n: number, over: Partial<Item>) =>
    makeItem({
      id: id(300 + n),
      createdAt: created,
      updatedAt: created,
      ...over,
    });
  return [
    make(1, {
      title: "Review the draft",
      schedule: timed("2030-03-13", "10:00", "11:00"),
    }),
    make(2, {
      title: "Call the bank",
      schedule: timed("2030-03-12", "14:00", "14:30"),
    }),
    make(3, {
      title: "Water the roses",
      schedule: timed("2030-03-14", "09:00", "09:30"),
    }),
    make(4, { title: "Pack for the trip", schedule: { kind: "unscheduled" } }),
    make(5, { type: "note", title: "Trip ideas", body: gardenBody }),
  ];
}

/**
 * A daily habit around the real today in UTC, for e2e/habits.spec.ts (Lately counts back from today, so its
 * dates cannot be fixed): "Stretch" every day for the last 20 days, done 1 to 3 and 6 to 12 days ago, skipped 4
 * days ago, the rest not done. Its spec runs in UTC with the clock pinned at noon.
 */
function habitsFixtures(now: Date): Item[] {
  const today = toLocalDate(now, "UTC");
  const make = (n: number, over: Partial<Item>) =>
    makeItem({
      id: id(500 + n),
      createdAt: created,
      updatedAt: created,
      ...over,
    });
  const series = id(501);
  const override = (n: number, ago: number, status: "done" | "dropped") => {
    const on = addDays(today, -ago);
    return make(n, {
      title: "Stretch",
      schedule: { kind: "day", on },
      recurrence: { kind: "override", seriesId: series, originalOn: on },
      status,
      completedAt: status === "done" ? instantAt(on, 8 * 60, "UTC") : null,
    });
  };
  const doneAgo = [1, 2, 3, 6, 7, 8, 9, 10, 11, 12];
  return [
    make(1, {
      title: "Stretch",
      schedule: { kind: "day", on: addDays(today, -20) },
      recurrence: {
        kind: "series",
        rule: { freq: "daily", interval: 1, end: { kind: "never" } },
      },
    }),
    ...doneAgo.map((ago, i) => override(10 + i, ago, "done")),
    override(30, 4, "dropped"),
  ];
}

/**
 * A fixed week far from any real today (Monday 3 to Sunday 9 June 2030, times in UTC), for e2e/weekly-review.spec.ts,
 * which pins today to Sunday 9 June: things done this week and one the week before, two left over, two in the Inbox,
 * two due soon and one due later, and a few planned for the coming week.
 */
function reviewFixtures(areas: Area[]): Item[] {
  const [work, home] = areas;
  const make = (n: number, over: Partial<Item>) =>
    makeItem({
      id: id(400 + n),
      createdAt: created,
      updatedAt: created,
      ...over,
    });
  const done = (at: string) => ({
    status: "done" as const,
    completedAt: new Date(at),
  });
  const day = (on: string) => ({ kind: "day", on: on as LocalDate }) as const;
  return [
    make(1, {
      title: "Send the invoice",
      areaId: work.id,
      schedule: day("2030-06-04"),
      ...done("2030-06-04T15:00:00Z"),
    }),
    make(2, {
      title: "Book the dentist",
      areaId: home.id,
      ...done("2030-06-06T10:00:00Z"),
    }),
    make(3, {
      title: "Draft the report",
      areaId: work.id,
      ...done("2030-06-07T16:00:00Z"),
    }),
    make(4, { title: "Last week's errand", ...done("2030-05-31T12:00:00Z") }),
    make(5, {
      title: "Fix the gate",
      areaId: home.id,
      schedule: day("2030-06-05"),
    }),
    make(6, { title: "Reply to Sam", schedule: day("2030-06-07") }),
    make(7, {
      title: "Sort the photos",
      createdAt: new Date("2030-06-01T09:00:00Z"),
    }),
    make(8, {
      title: "Look into bike repair",
      createdAt: new Date("2030-06-02T09:00:00Z"),
    }),
    make(9, {
      title: "Renew the insurance",
      schedule: day("2030-06-20"),
      dueOn: "2030-06-12" as LocalDate,
    }),
    make(10, {
      title: "Pay the council tax",
      dueOn: "2030-06-18" as LocalDate,
      schedule: day("2030-06-25"),
    }),
    make(11, {
      title: "Plan the autumn trip",
      dueOn: "2030-08-01" as LocalDate,
      schedule: day("2030-07-20"),
    }),
    make(12, {
      title: "Team planning",
      areaId: work.id,
      schedule: {
        kind: "timed",
        start: new Date("2030-06-10T09:00:00Z"),
        end: new Date("2030-06-10T10:00:00Z"),
      },
    }),
    make(13, { title: "Call the plumber", schedule: day("2030-06-10") }),
    make(14, { title: "Swim", areaId: home.id, schedule: day("2030-06-13") }),
  ];
}

/**
 * A fixed day far from any real today (Wednesday 12 June 2030, times in UTC), for e2e/estimates.spec.ts: two timed
 * blocks (9:00 to 10:00 and 14:00 to 15:30) and a task planned for the day with no time and no estimate yet.
 */
function estimatesFixtures(): Item[] {
  const timed = (from: string, to: string) =>
    ({
      kind: "timed",
      start: new Date(`2030-06-12T${from}:00Z`),
      end: new Date(`2030-06-12T${to}:00Z`),
    }) as const;
  const make = (n: number, over: Partial<Item>) =>
    makeItem({
      id: id(400 + n),
      createdAt: created,
      updatedAt: created,
      ...over,
    });
  return [
    make(1, {
      type: "event",
      title: "Design review",
      schedule: timed("09:00", "10:00"),
    }),
    make(2, { title: "Write the brief", schedule: timed("14:00", "15:30") }),
    make(3, {
      title: "Read the proposal",
      schedule: { kind: "day", on: "2030-06-12" as LocalDate },
    }),
  ];
}

/**
 * Which in-memory account a request uses: the fixtures, one that has never stored an item, one whose items sit
 * in areas, the same again with a tag for the filter tests, a busy week, a second busy week for the navigation tests
 * to change, a copy of the fixtures for the account deletion tests, or another for the settings tests, or one item
 * two days from the real today for the calendar feed tests, whose window is always around now.
 */
export type FakeAccountKind =
  | "fixtures"
  | "empty"
  | "areas"
  | "filters"
  | "busy"
  | "navigation"
  | "gestures"
  | "polish"
  | "actions"
  | "deletion"
  | "settings"
  | "flows"
  | "estimates"
  | "review"
  | "palette"
  | "feed"
  | "templates"
  | "goals"
  | "archive"
  | "habits"
  | "countdowns"
  | "pickers"
  | "timetable"
  | "coursework"
  | "year"
  | "reminders"
  | "welcome"
  | "sessions"
  | "restore"
  | "showcase";

function createAccount(kind: FakeAccountKind) {
  const busy =
    kind === "busy" ||
    kind === "navigation" ||
    kind === "gestures" ||
    kind === "polish" ||
    kind === "actions" ||
    kind === "palette";
  const areas = busy
    ? fakeAreasRepo([
        { name: "Work", color: "slate" },
        { name: "Home", color: "ochre" },
        { name: "Health", color: "moss" },
      ])
    : kind === "pickers"
      ? fakeAreasRepo([
          { name: "Work", color: "slate" },
          { name: "Home", color: "ochre" },
          { name: "Health", color: null },
        ])
      : kind === "showcase"
        ? fakeAreasRepo([...SHOWCASE_AREAS])
      : kind === "empty" || kind === "welcome"
        ? // A new account: the areas and colours handle_new_user() gives it (0027).
          fakeAreasRepo([
            { name: "Work", color: "slate" },
            { name: "Home", color: "ochre" },
            { name: "Health", color: "moss" },
          ])
        : fakeAreasRepo(["Work", "Home", "Health"]);
  const items =
    kind === "fixtures" ||
    kind === "deletion" ||
    kind === "settings" ||
    kind === "templates" ||
    kind === "goals" ||
    kind === "reminders"
      ? fixtures()
      : kind === "feed"
        ? feedFixtures(new Date())
        : kind === "areas" || kind === "filters" || kind === "pickers"
          ? areaFixtures(areas.rows)
          : kind === "archive"
            ? [
                ...areaFixtures(areas.rows),
                makeItem({
                  id: id(31),
                  type: "checklist",
                  title: "Winter coats",
                  createdAt: created,
                }),
                makeItem({
                  id: id(32),
                  title: "Wool scarf",
                  parentId: id(31),
                  createdAt: created,
                }),
              ]
            : busy
              ? busyFixtures(areas.rows, new Date())
              : kind === "flows"
                ? flowsFixtures()
                : kind === "review"
                  ? reviewFixtures(areas.rows)
                  : kind === "estimates" || kind === "sessions"
                    ? estimatesFixtures()
                    : kind === "habits"
                      ? habitsFixtures(new Date())
                      : kind === "countdowns"
                        ? countdownsFixtures(new Date())
                        : kind === "year"
                          ? yearFixtures(new Date())
                          : kind === "showcase"
                          ? showcaseItems(areas.rows)
                          : [];
  const fake = fakeRepo(items);
  fake.repo.listAreas = () => areas.repo.list();
  fake.repo.listAreaSets = async () => ({
    active: await areas.repo.list(),
    archived: await areas.repo.listArchived(),
  });
  if (kind === "fixtures" || kind === "settings") fake.tag(id(1), "errands");
  if (kind === "flows") fake.tag(id(304), "errands");
  // A second tag on the settings account, for the merge test.
  if (kind === "settings") fake.tag(id(2), "travel");
  // One tag across two areas, for the tag colour and tag filter tests.
  if (kind === "filters")
    for (const each of [id(22), id(23)]) fake.tag(each, "errands");
  if (kind === "showcase") for (const [itemId, tag] of SHOWCASE_TAGS) fake.tag(itemId, tag);
  const notesStore: NotesStore = {
    items,
    bodyText: new Map(),
    links:
      kind === "showcase"
        ? SHOWCASE_LINKS.map(([fromId, toId], n) => ({ id: `e2e00000-0000-4000-8000-${String(990 + n).padStart(12, "0")}` as LinkId, fromId, toId }))
        : [],
    tagged: fake,
  };
  for (const i of items)
    if (i.type === "note")
      notesStore.bodyText.set(i.id, bodyText(i.body as DocNode | null));

  const templates = fakeTemplatesRepo();
  const y = yearOfNow(new Date());
  const timetable = fakeTimetableRepo(
    kind === "year"
      ? {
          seed: {
            term: { start: `${y}-01-11` as LocalDate, end: `${y}-07-16` as LocalDate },
            breaks: [{ from: `${y}-02-15` as LocalDate, to: `${y}-02-19` as LocalDate, name: "Half term" }],
            classes: [],
          },
        }
      : kind === "showcase"
        ? { seed: showcaseTimetable() }
        : {},
  );
  const goals = fakeGoalsRepo({
    facts: (itemId) => {
      const item = items.find((i) => i.id === itemId);
      return item ? { item, archived: fake.archived.has(itemId) } : null;
    },
    exists: (itemId) => items.some((i) => i.id === itemId) || fake.trash.some((i) => i.id === itemId),
  });
  if (kind === "year") {
    // In memory, done before any page asks. The countdown is pinned by the test itself, through the detail panel:
    // the pin store is held per module, which a route bundle may not share with this one.
    void goals.repo.create({ title: "Finish the thesis", targetOn: `${y}-09-30` as LocalDate, areaId: null });
  }
  if (kind === "showcase")
    void (async () => {
      for (const { items: linked, ...goal } of showcaseGoals(areas.rows)) await goals.repo.link((await goals.repo.create(goal)).id, linked);
    })();
  const userId = "e2e00000-0000-4000-8000-0000000000aa";
  const at = (d: Date) => d.toISOString();
  const tables: Record<ExportTable, () => unknown[]> = {
    areas: () =>
      areas.rows.map(({ deletedAt, archivedAt, ...a }) => ({
        ...a,
        created_at: at(created),
        updated_at: at(created),
        deleted_at: deletedAt && at(deletedAt),
        archived_at: archivedAt ? at(archivedAt) : null,
      })),
    items: () =>
      items.map((i) => ({
        id: i.id,
        type: i.type,
        title: i.title,
        body: i.body,
        status: i.status,
        area_id: i.areaId,
        parent_id: i.parentId,
        position: i.position,
        ...scheduleToColumns(i.schedule),
        due_on: i.dueOn,
        ...recurrenceToColumns(i.recurrence),
        estimate_minutes: i.estimateMinutes,
        completed_at: i.completedAt && at(i.completedAt),
        created_at: at(i.createdAt),
        updated_at: at(i.updatedAt),
        deleted_at: null,
        archived_at: fake.archived.has(i.id)
          ? at(fake.archived.get(i.id)!)
          : null,
      })),
    links: () =>
      notesStore.links.map((l) => ({
        id: l.id,
        from_id: l.fromId,
        to_id: l.toId,
        kind: "reference",
        created_at: at(created),
        updated_at: at(created),
      })),
    tags: () =>
      fake.tags.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        created_at: at(created),
        updated_at: at(created),
      })),
    item_tags: () =>
      fake.itemTags.map((l) => ({
        item_id: l.itemId,
        tag_id: l.tagId,
        created_at: at(created),
        updated_at: at(created),
      })),
    goals: () =>
      goals.rows.map((g) => ({
        id: g.id,
        title: g.title,
        target_on: g.targetOn,
        area_id: g.areaId,
        completed_at: g.completedAt && at(g.completedAt),
        archived_at: g.archivedAt && at(g.archivedAt),
        created_at: at(g.createdAt),
        updated_at: at(g.createdAt),
      })),
    goal_items: () =>
      [...goals.linked].map(([itemId, goalId]) => ({
        goal_id: goalId,
        item_id: itemId,
        created_at: at(created),
        updated_at: at(created),
      })),
    templates: () =>
      templates.rows.map((t) => ({
        id: t.id,
        name: t.name,
        kind: t.kind,
        payload: t.payload,
        created_at: at(t.createdAt),
        updated_at: at(t.updatedAt),
      })),
    timetables: () =>
      timetable.box.row
        ? [{ term_start: timetable.box.row.term.start, term_end: timetable.box.row.term.end, breaks: timetable.box.row.breaks, classes: timetable.box.row.classes, created_at: at(created), updated_at: at(created) }]
        : [],
  };
  const readExport: PageReader = async (table, from, to) =>
    tables[table]().slice(from, to + 1);

  return {
    email: "e2e@axiis.invalid",
    userId,
    items: fake.repo,
    /** What starts pinned as a countdown. */
    pinned: kind === "showcase" ? SHOWCASE_PINS : [],
    notes: fakeNotesRepo(notesStore),
    areas: areas.repo,
    templates: templates.repo,
    timetable: timetable.repo,
    goals: goals.repo,
    deletion: memoryDeletionPort(),
    feed: memoryFeed({
      items: () => items,
      areas: () => areas.rows.filter((a) => a.deletedAt === null),
    }),
    devices: memoryDevices(),
    readExport,
    restore: fakeRestoreRepo({
      userId,
      areas: areas.rows,
      tags: fake.tags,
      items,
      trash: fake.trash,
      archived: fake.archived,
      bodyText: notesStore.bodyText,
      links: notesStore.links,
      itemTags: fake.itemTags,
      goals: goals.rows,
      goalItems: goals.linked,
      templates: templates.rows,
      timetable: timetable.box,
    }),
  };
}

export type FakeAccount = ReturnType<typeof createAccount> & {
  reset(): void;
  /** Who its offline outbox belongs to, one per account, so two accounts in one browser stay apart. */ owner: string;
};

const WEEKDAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

/**
 * The days Standup happens: Monday to Friday, and today's weekday as well when today is a weekend. Tests open
 * Today and expect the series' row there, so a weekday-only series would leave them nothing to find on a Saturday
 * or Sunday. On a weekday the rule is exactly Monday to Friday.
 */
function standupDays(today: LocalDate): (typeof WEEKDAY_CODES)[number][] {
  const todayCode = WEEKDAY_CODES[new Date(utcMidnight(today)).getUTCDay()];
  return [
    ...new Set<(typeof WEEKDAY_CODES)[number]>([
      "MO",
      "TU",
      "WE",
      "TH",
      "FR",
      todayCode,
    ]),
  ];
}

// On globalThis so every route bundle in the one `next dev` process shares one account of each kind.
const holder = globalThis as typeof globalThis & {
  axiisE2EAccounts?: Partial<
    Record<FakeAccountKind, ReturnType<typeof createAccount>>
  >;
};

export function fakeAccount(kind: FakeAccountKind = "fixtures"): FakeAccount {
  const accounts = (holder.axiisE2EAccounts ??= {});
  const account = (accounts[kind] ??= createAccount(kind));
  return {
    ...account,
    owner: `fake-${kind}`,
    reset() {
      accounts[kind] = createAccount(kind);
    },
  };
}
