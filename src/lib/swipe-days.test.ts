import { describe, expect, it } from "vitest";
import { swipeEnds, swipeGesture } from "./swipe-days";

describe("swipeGesture", () => {
  it("waits for a clear move, swipes on a sideways one, and leaves a scroll alone", () => {
    expect(swipeGesture(5, 4)).toBe("wait");
    expect(swipeGesture(-14, 3)).toBe("swipe");
    expect(swipeGesture(3, 14)).toBe("leave");
    expect(swipeGesture(12, 11)).toBe("leave");
  });
});

describe("swipeEnds", () => {
  it("goes on to the left and back to the right, when far enough or flicked", () => {
    expect(swipeEnds(-160, 0, 375)).toBe("next");
    expect(swipeEnds(160, 0, 375)).toBe("previous");
    expect(swipeEnds(-40, -0.8, 375)).toBe("next");
  });

  it("stays when short, barely moved, or turned back", () => {
    expect(swipeEnds(-60, 0, 375)).toBe("stay");
    expect(swipeEnds(-12, -2, 375)).toBe("stay");
    expect(swipeEnds(-200, 0.5, 375)).toBe("stay");
    expect(swipeEnds(0, 0, 375)).toBe("stay");
  });
});
