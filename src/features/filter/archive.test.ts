import { describe, expect, it } from "vitest";
import { area } from "@/features/today/test-support";
import { filterRows } from "./apply";
import { keeps, narrows, readFilter, trims } from "./model";

const work = area("Work");
const home = area("Home");

describe("archived areas in the filter", () => {
  it("leave their items out of every view, even when the address names one, without counting as narrowing", () => {
    const f = readFilter({}, [home], { tags: false, archived: [work.id] });
    expect(narrows(f)).toBe(false);
    expect(trims(f)).toBe(true);
    expect(keeps(f, { areaId: work.id }, undefined)).toBe(false);
    expect(keeps(f, { areaId: home.id }, undefined)).toBe(true);
    expect(keeps(f, { areaId: null }, undefined)).toBe(true);
    // An archived area is not among the live ones, so `?area=` cannot name it.
    expect(readFilter({ area: work.id }, [home], { tags: false, archived: [work.id] }).area).toBeNull();
  });

  it("narrow the row lists (Due, Lists, Notes)", () => {
    const f = readFilter({}, [home], { tags: false, archived: [work.id] });
    const rows = [
      { title: "a", areaId: work.id },
      { title: "b", areaId: home.id },
      { title: "c", areaId: null },
    ];
    expect(filterRows(rows, f).map((r) => r.title)).toEqual(["b", "c"]);
  });

  it("change nothing when none is archived", () => {
    const f = readFilter({}, [home, work], { tags: false });
    expect(f.archived).toBeUndefined();
    expect(trims(f)).toBe(false);
  });
});
