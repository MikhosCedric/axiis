import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { doneLine, loadLine, neighbours, planChoices, readStep, reviewWeeks, stepHref } from "./model";

const d = (s: string) => s as LocalDate;

describe("readStep", () => {
  it("reads a known step and falls back to the first", () => {
    expect(readStep("inbox")).toBe("inbox");
    expect(readStep(["due", "next"])).toBe("due");
    expect(readStep(undefined)).toBe("done");
    expect(readStep("nope")).toBe("done");
  });
});

describe("stepHref and neighbours", () => {
  it("keeps the first step's address bare and names the rest", () => {
    expect(stepHref("done")).toBe("/review");
    expect(stepHref("next")).toBe("/review?step=next");
  });

  it("has no step before the first or after the last", () => {
    expect(neighbours("done")).toEqual({ back: null, next: "leftover" });
    expect(neighbours("due")).toEqual({ back: "inbox", next: "next" });
    expect(neighbours("finish")).toEqual({ back: "next", next: null });
  });
});

describe("planChoices", () => {
  it("offers today through the end of the coming week", () => {
    const { nextWeek } = reviewWeeks(d("2030-06-09"));
    const choices = planChoices(d("2030-06-09"), nextWeek);
    expect(choices.map((c) => c.on)).toEqual(["2030-06-09", "2030-06-10", "2030-06-11", "2030-06-12", "2030-06-13", "2030-06-14", "2030-06-15", "2030-06-16"]);
    expect(choices.slice(0, 3).map((c) => c.label)).toEqual(["Today", "Tomorrow", "Tuesday 11 June"]);
  });

  it("runs to the end of next week from early in this one", () => {
    const { nextWeek } = reviewWeeks(d("2030-06-03"));
    expect(planChoices(d("2030-06-03"), nextWeek)).toHaveLength(14);
  });
});

describe("words", () => {
  it("counts the week calmly", () => {
    expect(doneLine(0, false)).toBe("Nothing was marked done this week.");
    expect(doneLine(1, false)).toBe("1 thing was marked done this week.");
    expect(doneLine(7, false)).toBe("7 things were marked done this week.");
    expect(doneLine(500, true)).toBe("500+ things were marked done this week.");
  });

  it("says how full a day is", () => {
    expect(loadLine({ date: d("2030-06-10"), count: 0, titles: [] })).toBe("Nothing planned");
    expect(loadLine({ date: d("2030-06-10"), count: 1, titles: ["A"] })).toBe("1 planned");
    expect(loadLine({ date: d("2030-06-10"), count: 4, titles: ["A"] })).toBe("4 planned");
  });
});
