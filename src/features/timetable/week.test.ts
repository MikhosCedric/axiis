import { describe, expect, it } from "vitest";
import type { ItemId } from "@/domain/item";
import type { Weekday } from "@/domain/recurrence";
import type { ClassView } from "./model";
import { weekPicture } from "./week";

const cls = (name: string, days: Weekday[], start: number, length: number): ClassView => ({ id: name as ItemId, name, room: "", days, start, length, areaId: null });

describe("weekPicture", () => {
  it("is nothing without classes", () => {
    expect(weekPicture([], 40)).toBeNull();
  });

  it("draws Monday to Friday over the hours classes use, and puts each class on its days", () => {
    const w = weekPicture([cls("Biology", ["MO", "WE"], 9 * 60, 60), cls("Lab", ["TH"], 14 * 60 + 30, 150)], 40)!;
    expect(w.days.map((d) => d.day)).toEqual(["MO", "TU", "WE", "TH", "FR"]);
    expect(w.days.map((d) => d.blocks.map((b) => b.item.title))).toEqual([["Biology"], [], ["Biology"], ["Lab"], []]);
    expect(w.hours).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(w.days[3].blocks[0]).toMatchObject({ top: 5.5 * 40, height: 100 });
  });

  it("adds a weekend day only when a class meets on it", () => {
    expect(weekPicture([cls("Choir", ["SA"], 600, 60)], 40)!.days.map((d) => d.day)).toEqual(["MO", "TU", "WE", "TH", "FR", "SA"]);
    expect(weekPicture([cls("Choir", ["SU"], 600, 60)], 40)!.days.map((d) => d.day)).toEqual(["MO", "TU", "WE", "TH", "FR", "SU"]);
  });

  it("sets clashing classes side by side", () => {
    const [monday] = weekPicture([cls("A", ["MO"], 540, 60), cls("B", ["MO"], 570, 60)], 40)!.days;
    expect(monday.blocks.map((b) => [b.item.title, b.column, b.columns])).toEqual([["A", 0, 2], ["B", 1, 2]]);
  });

  it("ends a class that runs past midnight with its day", () => {
    const w = weekPicture([cls("Night lab", ["FR"], 23 * 60, 120)], 40)!;
    expect(w.hours).toEqual([23, 24]);
    expect(w.days[4].blocks[0]).toMatchObject({ height: 40, after: true });
  });
});
