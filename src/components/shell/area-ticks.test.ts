import { describe, expect, it } from "vitest";
import { isOnlyShown, onlyShown } from "./area-ticks";

describe("show only this area", () => {
  const ids = ["a", "b", "c"];

  it("hides every other area", () => {
    expect(onlyShown(ids, "b")).toEqual(["a", "c"]);
  });

  it("knows when one area is the only one showing", () => {
    expect(isOnlyShown(ids, ["a", "c"], "b")).toBe(true);
    expect(isOnlyShown(ids, ["a"], "b")).toBe(false);
    expect(isOnlyShown(ids, ["a", "b", "c"], "b")).toBe(false);
    expect(isOnlyShown(["b"], [], "b")).toBe(false);
  });
});
