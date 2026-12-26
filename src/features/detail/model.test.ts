import { describe, expect, it } from "vitest";
import { ITEM_TYPES, type ItemId, type LocalDate } from "@/domain/item";
import { area, makeItem } from "@/features/today/test-support";
import { buildDetail, describeWhen, planOptions, progressLine, retimed, subtaskPolicy, takesSessions, timeFrom } from "./model";

describe("retimed", () => {
  const standup = { start: 570, length: 15 };

  it("keeps the length when only the start was changed, so 09:30 to 09:45 moved to 11:00 ends at 11:15", () => {
    expect(retimed(standup, "11:00", "09:45", false)).toEqual({ start: 660, length: 15 });
  });

  it("takes the end as typed once the end field was changed too", () => {
    expect(retimed(standup, "09:00", "09:45", true)).toEqual({ start: 540, length: 45 });
    expect(retimed(standup, "09:30", "10:30", true)).toEqual({ start: 570, length: 60 });
  });

  it("reads the fields as they are with no time before, or when they cannot be read", () => {
    expect(retimed(null, "11:00", "", false)).toEqual({ start: 660, length: 30 });
    expect(retimed(standup, "nope", "09:45", false)).toBeNull();
  });
});

describe("timeFrom", () => {
  it("reads a start and an end as minutes and a length", () => {
    expect(timeFrom("14:00", "15:30")).toEqual({ start: 840, length: 90 });
  });

  it("runs past midnight when the end is not after the start", () => {
    expect(timeFrom("23:00", "01:00")).toEqual({ start: 1380, length: 120 });
    expect(timeFrom("09:00", "09:00")).toEqual({ start: 540, length: 1440 });
  });

  it("gives a start with no end the default length, and nothing without a start", () => {
    expect(timeFrom("07:15", "")).toEqual({ start: 435, length: 30 });
    expect(timeFrom("", "10:00")).toBeNull();
    expect(timeFrom("24:00", "")).toBeNull();
  });

  it("refuses an end it cannot read rather than guessing a length", () => {
    expect(timeFrom("07:15", "7xm")).toBeNull();
    expect(timeFrom("07:15", "25:00")).toBeNull();
  });

  it("reads either clock in either field", () => {
    expect(timeFrom("9:30 AM", "2pm")).toEqual({ start: 570, length: 270 });
    expect(timeFrom("9:30\u00a0PM", "23:00")).toEqual({ start: 1290, length: 90 });
    expect(timeFrom("21:30", "12:15 AM")).toEqual({ start: 1290, length: 165 });
  });
});

const parentId = "00000000-0000-4000-8000-0000000000aa" as ItemId;
const NONE = { kind: "none" } as const;

describe("subtaskPolicy", () => {
  it.each([
    ["task", null, { kind: "holds-subtasks" }],
    ["checklist", null, { kind: "holds-subtasks" }],
    ["note", null, { kind: "no-subtasks" }],
    ["event", null, { kind: "no-subtasks" }],
    ["task", parentId, { kind: "is-subtask", parentId }],
    ["checklist", parentId, { kind: "is-subtask", parentId }],
    ["note", parentId, { kind: "is-subtask", parentId }],
    ["event", parentId, { kind: "is-subtask", parentId }],
  ] as const)("%s with parent %s", (type, parent, expected) => {
    expect(subtaskPolicy({ type, parentId: parent, recurrence: NONE })).toEqual(expected);
  });

  it("never lets a subtask hold subtasks of its own", () => {
    for (const type of ITEM_TYPES) {
      expect(subtaskPolicy({ type, parentId, recurrence: NONE }).kind).not.toBe("holds-subtasks");
    }
  });
});

describe("buildDetail", () => {
  const base = { areas: [], subtasks: [], parent: null, timeZone: "UTC", clock: "24" as const, today: "2026-10-06" as LocalDate };

  describe("Lately", () => {
    const rule = { freq: "daily", interval: 1, end: { kind: "never" } } as const;
    const series = (type: "task" | "event" | "checklist") =>
      makeItem({ type, schedule: { kind: "day", on: "2026-10-03" as LocalDate }, recurrence: { kind: "series", rule } });
    const marks = [{ originalOn: "2026-10-05" as LocalDate, status: "done" as const, on: "2026-10-05" as LocalDate }];

    it("shows on a repeating task or checklist, read from its overrides", () => {
      const view = buildDetail({ ...base, item: series("task"), marks });
      expect(view.lately?.dots.map((d) => d.state)).toEqual(["missed", "missed", "done"]);
      expect(view.lately?.run).toBe("Done the last time");
      expect(buildDetail({ ...base, item: series("checklist"), marks }).lately).not.toBeNull();
    });

    it("shows on an override, from its series", () => {
      const s = series("task");
      const item = makeItem({ recurrence: { kind: "override", seriesId: s.id, originalOn: "2026-10-06" as LocalDate } });
      expect(buildDetail({ ...base, item, series: s, marks }).lately?.share).toBe("1 of 3 in the last 30 days");
    });

    it("leaves it out for an event, something that does not repeat, and an override whose series is gone", () => {
      expect(buildDetail({ ...base, item: series("event"), marks }).lately).toBeNull();
      expect(buildDetail({ ...base, item: makeItem(), marks }).lately).toBeNull();
      const orphan = makeItem({ recurrence: { kind: "override", seriesId: "00000000-0000-4000-8000-0000000000ff" as ItemId, originalOn: "2026-10-06" as LocalDate } });
      expect(buildDetail({ ...base, item: orphan, series: null, marks }).lately).toBeNull();
    });
  });

  it("lists subtasks only for an item that may hold them", () => {
    const child = makeItem({ title: "Pack charger", status: "done" });
    const task = buildDetail({ ...base, item: makeItem({ type: "task" }), subtasks: [child] });
    expect(task.nesting).toEqual({ kind: "holds-subtasks", subtasks: [{ id: child.id, title: "Pack charger", done: true, when: null }] });

    for (const type of ["note", "event"] as const) {
      expect(buildDetail({ ...base, item: makeItem({ type }), subtasks: [child] }).nesting).toEqual({ kind: "no-subtasks" });
    }
  });

  it("points a subtask at its parent and offers no list of its own", () => {
    const parent = makeItem({ title: "Trip" });
    const view = buildDetail({ ...base, item: makeItem({ parentId: parent.id }), parent, subtasks: [makeItem()] });
    expect(view.nesting).toEqual({ kind: "is-subtask", parent: { id: parent.id, title: "Trip" } });
  });

  it("keeps the parent link quiet when the parent is gone", () => {
    const view = buildDetail({ ...base, item: makeItem({ parentId }) });
    expect(view.nesting).toEqual({ kind: "is-subtask", parent: null });
  });

  it("gives notes no time, and carries area, done and areas through", () => {
    const work = area("Work");
    const note = buildDetail({ ...base, item: makeItem({ type: "note" }) });
    expect(note.when).toBeNull();

    const done = buildDetail({ ...base, areas: [work], item: makeItem({ status: "done", areaId: work.id }) });
    expect(done.item.done).toBe(true);
    expect(done.item.areaId).toBe(work.id);
    expect(done.areas).toEqual([{ id: work.id, name: "Work", color: null }]);
    expect(done.when).toBe("No day yet, in the Inbox");
  });
});

describe("describeWhen", () => {
  it("names an unscheduled item and a day-only plan", () => {
    expect(describeWhen({ kind: "unscheduled" }, "UTC", "24")).toBe("No day yet, in the Inbox");
    expect(describeWhen({ kind: "day", on: "2026-10-06" as LocalDate }, "UTC", "24")).toBe("Tuesday 6 October");
  });

  it("names the year of a day in another year than today's", () => {
    const today = "2026-12-30" as LocalDate;
    expect(describeWhen({ kind: "day", on: "2026-12-31" as LocalDate }, "UTC", "24", today)).toBe("Thursday 31 December");
    expect(describeWhen({ kind: "day", on: "2027-01-07" as LocalDate }, "UTC", "24", today)).toBe("Thursday 7 January 2027");
    const schedule = { kind: "timed" as const, start: new Date("2026-12-31T23:00:00Z"), end: new Date("2027-01-01T01:00:00Z") };
    expect(describeWhen(schedule, "UTC", "24", today)).toBe("Thursday 31 December, 23:00 to Friday 1 January 2027, 01:00");
  });

  it("formats a timed plan in the user's zone, not the server's", () => {
    const schedule = {
      kind: "timed" as const,
      start: new Date("2026-10-06T03:30:00Z"),
      end: new Date("2026-10-06T04:00:00Z"),
    };
    expect(describeWhen(schedule, "UTC", "24")).toBe("Tuesday 6 October, 03:30 to 04:00");
    expect(describeWhen(schedule, "Asia/Kolkata", "24")).toBe("Tuesday 6 October, 09:00 to 09:30");
    expect(describeWhen(schedule, "Asia/Kolkata", "12").replace(/ /g, " ")).toBe("Tuesday 6 October, 9:00 AM to 9:30 AM");
  });

  it("names the end day when a plan runs past midnight", () => {
    const schedule = {
      kind: "timed" as const,
      start: new Date("2026-10-06T22:00:00Z"),
      end: new Date("2026-10-07T01:00:00Z"),
    };
    expect(describeWhen(schedule, "UTC", "24")).toBe("Tuesday 6 October, 22:00 to Wednesday 7 October, 01:00");
  });

  it("does not throw on a stored plan that runs into a five-digit year", () => {
    const schedule = {
      kind: "timed" as const,
      start: new Date("9999-12-31T23:30:00Z"),
      end: new Date(Date.UTC(10000, 0, 1, 0, 30)),
    };
    expect(describeWhen(schedule, "UTC", "24")).toBe("Friday 31 December, 23:30 to Saturday 1 January, 00:30");
    expect(describeWhen({ kind: "day", on: "10000-01-01" as LocalDate }, "UTC", "24")).toBe("Saturday 1 January");  });
});

describe("due", () => {
  const base = { areas: [], subtasks: [], parent: null, timeZone: "UTC", clock: "24" as const, today: "2026-10-06" as LocalDate };
  const daily = { freq: "daily", interval: 1, end: { kind: "never" } } as const;

  it("lets a one-off task or checklist set its due date, and nothing else", () => {
    const due = "2026-10-09" as LocalDate;
    expect(buildDetail({ ...base, item: makeItem({ dueOn: due }) }).due).toEqual({ on: due, editable: true });
    expect(buildDetail({ ...base, item: makeItem({ type: "checklist" }) }).due).toEqual({ on: null, editable: true });
    for (const item of [
      makeItem({ type: "event", dueOn: due }),
      makeItem({ type: "note" }),
      makeItem({ schedule: { kind: "day", on: due }, recurrence: { kind: "series", rule: daily } }),
    ]) {
      expect(buildDetail({ ...base, item }).due.editable).toBe(false);
    }
  });
});

describe("progressLine", () => {
  it("counts done subtasks, and says nothing when there are none", () => {
    expect(progressLine([])).toBeNull();
    expect(progressLine([{ done: true }, { done: false }, { done: true }])).toBe("2 of 3 done");
  });
});

describe("retype", () => {
  const base = { areas: [], subtasks: [], parent: null, timeZone: "UTC", clock: "24" as const, today: "2026-10-06" as LocalDate };

  it("offers a type choice to a top-level task, event or checklist, never to a note or a subtask", () => {
    for (const type of ["task", "event", "checklist"] as const) {
      expect(buildDetail({ ...base, item: makeItem({ type }) }).retype).toBe(true);
    }
    expect(buildDetail({ ...base, item: makeItem({ type: "note" }) }).retype).toBe(false);
    expect(buildDetail({ ...base, item: makeItem({ parentId }) }).retype).toBe(false);
  });
});

describe("planOptions", () => {
  const base = { areas: [], subtasks: [], parent: null, timeZone: "UTC", clock: "24" as const, today: "2026-10-06" as LocalDate };
  const daily = { freq: "daily", interval: 1, end: { kind: "never" } } as const;

  it("lets a one-off item go to any day, and off it or timed only once it has one", () => {
    const waiting = buildDetail({ ...base, item: makeItem() });
    expect(waiting.day).toBeNull();
    expect(waiting.today).toBe("2026-10-06");
    expect(planOptions(waiting, "one")).toEqual({ days: true, unplan: false, time: false, firstDay: false });

    const planned = buildDetail({ ...base, item: makeItem({ type: "event", schedule: { kind: "day", on: "2026-10-08" as LocalDate } }) });
    expect(planned.day).toBe("2026-10-08");
    expect(planOptions(planned, "one")).toEqual({ days: true, unplan: true, time: true, firstDay: false });
  });

  it("offers a note nothing", () => {
    expect(planOptions(buildDetail({ ...base, item: makeItem({ type: "note" }) }), "one")).toEqual({
      days: false,
      unplan: false,
      time: false,
      firstDay: false,
    });
  });

  it("keeps a series on its First day, and moves one occurrence only with This one, never off its day", () => {
    const series = makeItem({ schedule: { kind: "day", on: "2026-10-05" as LocalDate }, recurrence: { kind: "series", rule: daily } });
    expect(planOptions(buildDetail({ ...base, item: series }), "one")).toEqual({ days: false, unplan: false, time: true, firstDay: true });

    const override = makeItem({
      schedule: { kind: "day", on: "2026-10-07" as LocalDate },
      recurrence: { kind: "override", seriesId: series.id, originalOn: "2026-10-07" as LocalDate },
    });
    const view = buildDetail({ ...base, item: override, series });
    expect(planOptions(view, "one")).toEqual({ days: true, unplan: false, time: true, firstDay: false });
    expect(planOptions(view, "all")).toEqual({ days: false, unplan: false, time: true, firstDay: true });

    // Once its series is gone it is an ordinary item.
    expect(planOptions(buildDetail({ ...base, item: override, series: null }), "one").unplan).toBe(true);
  });
});

describe("takesSessions", () => {
  const today = "2026-10-05" as LocalDate;
  const task = (over = {}) => makeItem({ dueOn: "2026-10-05" as LocalDate, ...over });
  it("is for an open task of its own that is due today or later", () => {
    expect(takesSessions(task(), today)).toBe(true);
    expect(takesSessions(task({ dueOn: "2026-10-04" }), today)).toBe(false);
    expect(takesSessions(task({ dueOn: null }), today)).toBe(false);
    expect(takesSessions(task({ status: "done" }), today)).toBe(false);
    expect(takesSessions(task({ type: "checklist" }), today)).toBe(false);
    expect(takesSessions(task({ parentId: makeItem().id }), today)).toBe(false);
  });
});

it("says when a subtask with a day of its own is", () => {
  const child = makeItem({ title: "Essay, session 1", schedule: { kind: "timed", start: new Date("2026-10-08T12:00:00Z"), end: new Date("2026-10-08T13:00:00Z") } });
  const view = buildDetail({ item: makeItem(), areas: [], subtasks: [child], parent: null, timeZone: "UTC", clock: "24", today: "2026-10-06" as LocalDate });
  expect(view.nesting).toMatchObject({ subtasks: [{ when: "Thu 8 Oct, 12:00" }] });
});
