import { describe, expect, it } from "vitest";
import { sheetGesture, sheetReleases } from "./sheet-drag";

describe("sheetGesture", () => {
  it("waits for a clear move, pulls on a move down, and leaves the rest alone", () => {
    expect(sheetGesture(2, 3)).toBe("wait");
    expect(sheetGesture(3, 12)).toBe("pull");
    expect(sheetGesture(3, -12)).toBe("leave");
    expect(sheetGesture(14, 9)).toBe("leave");
  });
});

describe("sheetReleases", () => {
  it("leaves when far enough down or thrown, and settles back otherwise", () => {
    expect(sheetReleases(200, 0, 700)).toBe(true);
    expect(sheetReleases(60, 0, 700)).toBe(false);
    expect(sheetReleases(40, 0.9, 700)).toBe(true);
    expect(sheetReleases(100, 0, 300)).toBe(true);
  });

  it("stays when it is being pushed back up", () => {
    expect(sheetReleases(300, -0.4, 700)).toBe(false);
    expect(sheetReleases(0, 1, 700)).toBe(false);
  });
});
