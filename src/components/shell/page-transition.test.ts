import { describe, expect, it } from "vitest";
import { placeOf, zoomOf } from "./page-transition";

const zoom = (from: string, to: string) => zoomOf(placeOf(from), placeOf(to));

describe("zoomOf", () => {
  it("zooms out to a wider span and in to a narrower one", () => {
    expect(zoom("/today", "/week")).toBe("out");
    expect(zoom("/week/2026-12-21", "/month")).toBe("out");
    expect(zoom("/day/2026-12-22", "/year")).toBe("out");
    expect(zoom("/year", "/month/2026-03")).toBe("in");
    expect(zoom("/month", "/day/2026-12-09")).toBe("in");
    expect(zoom("/week", "/today")).toBe("in");
  });

  it("does not zoom between pages of one breadth or to a page that is no span", () => {
    expect(zoom("/month/2026-11", "/month/2026-12")).toBeNull();
    expect(zoom("/inbox", "/week")).toBeNull();
    expect(zoom("/month", "/due")).toBeNull();
    expect(zoom("/settings", "/notes")).toBeNull();
  });
});
