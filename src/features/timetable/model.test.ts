import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import {
  breakProblem,
  classDates,
  classProblem,
  firstClassDate,
  inBreaks,
  nameFrom,
  skippedDates,
  termProblem,
  titleOf,
  type Break,
  type ClassInput,
  type Term,
} from "./model";

const d = (s: string) => s as LocalDate;
const term: Term = { start: d("2026-09-07"), end: d("2026-09-27") }; // Monday to Sunday, three weeks
const brk = (from: string, to: string): Break => ({ from: d(from), to: d(to), name: "" });

describe("class dates", () => {
  it("starts on the first matching weekday on or after the term's start", () => {
    expect(firstClassDate(["MO"], term)).toBe("2026-09-07");
    expect(firstClassDate(["WE", "FR"], term)).toBe("2026-09-09");
    expect(firstClassDate(["SU"], { start: d("2026-09-08"), end: d("2026-09-30") })).toBe("2026-09-13");
  });

  it("is null when no chosen weekday falls in the term", () => {
    expect(firstClassDate(["SA"], { start: d("2026-09-07"), end: d("2026-09-10") })).toBeNull();
    expect(firstClassDate([], term)).toBeNull();
  });

  it("lists every meeting up to and including the term's last day", () => {
    expect(classDates(["MO", "SU"], term)).toEqual(["2026-09-07", "2026-09-13", "2026-09-14", "2026-09-20", "2026-09-21", "2026-09-27"]);
  });

  it("runs across a new year", () => {
    const winter: Term = { start: d("2026-12-28"), end: d("2027-01-12") };
    expect(classDates(["TU"], winter)).toEqual(["2026-12-29", "2027-01-05", "2027-01-12"]);
  });

  it("handles a leap day", () => {
    expect(classDates(["TU"], { start: d("2028-02-22"), end: d("2028-03-07") })).toEqual(["2028-02-22", "2028-02-29", "2028-03-07"]);
  });
});

describe("breaks", () => {
  it("include both of their ends", () => {
    expect(inBreaks([brk("2026-09-14", "2026-09-18")], d("2026-09-14"))).toBe(true);
    expect(inBreaks([brk("2026-09-14", "2026-09-18")], d("2026-09-18"))).toBe(true);
    expect(inBreaks([brk("2026-09-14", "2026-09-18")], d("2026-09-19"))).toBe(false);
  });

  it("take away only the class days they cover, and nothing outside the term", () => {
    expect(skippedDates(["MO", "WE"], term, [brk("2026-09-14", "2026-09-16")])).toEqual(["2026-09-14", "2026-09-16"]);
    expect(skippedDates(["MO"], term, [brk("2026-08-01", "2026-08-31"), brk("2026-10-01", "2026-10-31")])).toEqual([]);
  });
});

describe("problems", () => {
  it("names a term that ends first or runs too long", () => {
    expect(termProblem(term)).toBeNull();
    expect(termProblem({ start: d("2026-09-07"), end: d("2026-09-06") })).toMatch(/ends before/);
    expect(termProblem({ start: d("2026-01-01"), end: d("2027-03-01") })).toMatch(/400 days/);
    expect(termProblem({ start: d("2026-01-01"), end: d("2027-02-05") })).toBeNull();
  });

  it("names a break that ends first", () => {
    expect(breakProblem(brk("2026-09-14", "2026-09-14"))).toBeNull();
    expect(breakProblem(brk("2026-09-15", "2026-09-14"))).toMatch(/ends before/);
  });

  it("names what a class lacks", () => {
    const ok: ClassInput = { name: "Maths", days: ["MO"], start: 540, length: 60, room: "", areaId: null };
    expect(classProblem(ok, term)).toBeNull();
    expect(classProblem({ ...ok, name: "  " }, term)).toMatch(/name/);
    expect(classProblem({ ...ok, days: [] }, term)).toMatch(/weekday/);
    expect(classProblem({ ...ok, length: 0 }, term)).toMatch(/1 minute/);
    expect(classProblem({ ...ok, start: 1440 }, term)).toMatch(/start/);
    expect(classProblem({ ...ok, days: ["SA"] }, { start: d("2026-09-07"), end: d("2026-09-09") })).toMatch(/inside the term/);
  });
});

describe("titles", () => {
  it("add the room and read it back", () => {
    expect(titleOf("Maths", "")).toBe("Maths");
    expect(titleOf("Maths", "B12")).toBe("Maths · B12");
    expect(nameFrom("Maths · B12", "B12")).toBe("Maths");
    expect(nameFrom("Maths", "")).toBe("Maths");
    expect(nameFrom("Renamed", "B12")).toBe("Renamed");
  });
});
