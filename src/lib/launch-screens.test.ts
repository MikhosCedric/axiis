import { describe, expect, it } from "vitest";
import { LAUNCH_SCREENS } from "./launch-screens";

describe("LAUNCH_SCREENS", () => {
  it("draws each phone's own pixels, once in light and once in dark", () => {
    const names = LAUNCH_SCREENS.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(LAUNCH_SCREENS.map((s) => s.media)).size).toBe(names.length);
    expect(LAUNCH_SCREENS.find((s) => s.name === "1179x2556-dark")).toMatchObject({
      width: 1179,
      height: 2556,
      media: "(prefers-color-scheme: dark) and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
    });
  });
});
