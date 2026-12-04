import { describe, expect, it } from "vitest";
import type { QuickItem } from "@/features/actions/model";
import type { LocalDate } from "@/domain/item";
import { FIRST_DAY_NOTE, peekOptions, peekWhen } from "./peek-model";

const item = (over: Partial<QuickItem> = {}): QuickItem => ({
  key: "k",
  title: "Walk",
  type: "task",
  done: false,
  series: "none",
  occurrence: null,
  day: "2026-03-14" as LocalDate,
  time: { start: 600, length: 120 },
  areaId: null,
  subtask: false,
  ...over,
});

describe("what a block's popup offers", () => {
  it("offers a one-off everything", () => {
    expect(peekOptions(item(), "one")).toEqual({ scoped: false, date: true, dateNote: null, inbox: true, time: true, type: true, done: true });
  });

  it("asks which for a repeating item, and moves only this one", () => {
    const one = item({ series: "occurrence" });
    expect(peekOptions(one, "one")).toMatchObject({ scoped: true, date: true, inbox: false, time: true, dateNote: null });
    expect(peekOptions(one, "all")).toMatchObject({ date: false, inbox: false, time: true, dateNote: FIRST_DAY_NOTE });
  });

  it("gives an Inbox item no time and no way back to the Inbox", () => {
    expect(peekOptions(item({ day: null, time: null }), "one")).toMatchObject({ date: true, inbox: false, time: false });
  });

  it("keeps a subtask's type", () => {
    expect(peekOptions(item({ subtask: true }), "one").type).toBe(false);
  });

  it("says when in words", () => {
    expect(peekWhen(item(), "24")).toBe("Saturday 14 March, 10:00 to 12:00");
    expect(peekWhen(item({ time: null }), "24")).toBe("Saturday 14 March, any time");
    expect(peekWhen(item({ day: null, time: null }), "24")).toBe("No day yet, in the Inbox");
    expect(peekWhen(item({ time: { start: 23 * 60, length: 120 } }), "24")).toBe("Saturday 14 March, 23:00 to 01:00");
  });
});
