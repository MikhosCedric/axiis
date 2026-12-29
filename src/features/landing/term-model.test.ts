import { describe, expect, it } from "vitest";
import { PARTS } from "@/features/sessions/plan";
import { EXAM, HOURS_OFFERED, studySessions, TERM_AXIS, TERM_CLASSES } from "./term-model";

describe("studySessions", () => {
  const all = HOURS_OFFERED.flatMap((h) => PARTS.map((p) => ({ h, p, sessions: studySessions(h, p) })));

  it("places every hour asked for, all of them before the exam and inside the hours drawn", () => {
    for (const { h, p, sessions } of all) {
      expect(sessions, `${h}h in the ${p}`).toHaveLength(h);
      for (const s of sessions) {
        expect(s.day).toBeGreaterThanOrEqual(0);
        expect(s.day).toBeLessThan(EXAM.day);
        expect(s.start).toBeGreaterThanOrEqual(TERM_AXIS.start);
        expect(s.start + s.length).toBeLessThanOrEqual(TERM_AXIS.end);
      }
    }
  });

  it("never lands on a class", () => {
    for (const { sessions } of all) for (const s of sessions) for (const c of TERM_CLASSES) if (c.days.includes(s.day)) expect(s.start + s.length <= c.start || s.start >= c.end).toBe(true);
  });

  it("goes one a day before two", () => {
    expect(studySessions(4, "evening").map((s) => s.day)).toEqual([0, 1, 2, 3]);
  });
});
