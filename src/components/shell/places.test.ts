import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { GO_PLACES } from "@/features/palette/shortcuts";
import { HIDEABLE_PLACES, isListed, place, PLACE_GROUPS, PLACES, readHiddenPlaces } from "./places";

const today = "2026-10-06" as LocalDate;

describe("hidden places", () => {
  it("reads only pages that can be hidden, each once", () => {
    expect(readHiddenPlaces("tags.goals.goals.today.settings.<b>")).toEqual(["goals", "tags"]);
    expect(readHiddenPlaces(undefined)).toEqual([]);
  });

  it("can hide every place that is not a tab, a calendar span, Search or Settings", () => {
    const stay = PLACES.filter((p) => p.tab || p.span || p.id === "search" || p.id === "settings").map((p) => p.id);
    expect([...HIDEABLE_PLACES, ...stay].sort()).toEqual(PLACES.map((p) => p.id).sort());
  });

  it("lists a hidden page while it is on screen", () => {
    expect(isListed(place("goals"), ["goals"], "/today", today)).toBe(false);
    expect(isListed(place("goals"), ["goals"], "/goals/1", today)).toBe(true);
    expect(isListed(place("lists"), ["goals"], "/today", today)).toBe(true);
  });
});

describe("PLACES", () => {
  it("groups the side panel's places as Calendar, Tasks and Library", () => {
    const grouped = Object.fromEntries(PLACE_GROUPS.map((g) => [g, PLACES.filter((p) => p.group === g).map((p) => p.navLabel ?? p.label)]));
    expect(grouped).toEqual({ Calendar: ["Day", "Week", "Month", "Year"], Tasks: ["Inbox", "Due", "Done"], Library: ["Lists", "Goals", "Notes", "Tags", "Timetable"] });
  });

  it("keeps four tabs for the phone bar", () => {
    expect(PLACES.filter((p) => p.tab).map((p) => p.navLabel ?? p.label)).toEqual(["Day", "Inbox", "Due", "Notes"]);
  });

  it("gives the four calendar places the keys D, W, M and Y, and no other place a span", () => {
    expect(PLACES.flatMap((p) => (p.span ? [[p.id, p.span.is, p.span.key]] : []))).toEqual([
      ["today", "day", "d"],
      ["week", "week", "w"],
      ["month", "month", "m"],
      ["year", "year", "y"],
    ]);
  });

  it("gives every place a short hint, and each place knows its own page", () => {
    for (const p of PLACES) {
      expect(p.hint.length, p.label).toBeGreaterThan(0);
      expect(p.hint.length, p.label).toBeLessThanOrEqual(40);
      expect(p.here(p.href, today), p.label).toBe(true);
    }
    expect(PLACES.find((p) => p.id === "today")!.here(`/day/${today}`, today)).toBe(true);
    expect(PLACES.find((p) => p.id === "today")!.here("/day/2026-10-09", today)).toBe(true);
    expect(PLACES.find((p) => p.id === "month")!.here("/month/2026-11", today)).toBe(true);
    expect(PLACES.find((p) => p.id === "settings")!.here("/trash", today)).toBe(true);
  });

  it("keeps the weekly review, Search and Settings off the rail's lists but reachable by G and a key", () => {
    expect(PLACES.filter((p) => p.group === null).map((p) => p.label)).toEqual(["Countdowns", "Weekly review", "Search", "Settings"]);
    expect(GO_PLACES.map((p) => [p.key, p.href])).toEqual([
      ["t", "/today"],
      ["w", "/week"],
      ["m", "/month"],
      ["y", "/year"],
      ["i", "/inbox"],
      ["d", "/due"],
      ["f", "/done"],
      ["l", "/lists"],
      ["o", "/goals"],
      ["n", "/notes"],
      ["h", "/tags"],
      ["c", "/countdowns"],
      ["r", "/review"],
      ["s", "/search"],
      [",", "/settings"],
    ]);
  });
});
