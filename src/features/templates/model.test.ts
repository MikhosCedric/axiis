import { describe, expect, it } from "vitest";
import type { ItemId, LocalDate } from "@/domain/item";
import { templateSection } from "@/features/palette/model";
import { dayPageDate, insertedLine } from "./model";

const today = "2030-03-11" as LocalDate;
const templates = [
  { id: "a", name: "Packing" },
  { id: "b", name: "Weekly shop" },
];
const labels = (input: string, list: typeof templates | null = templates) => templateSection(input, list).flatMap((s) => s.commands.map((c) => c.label));

describe("the palette's templates", () => {
  it("offers every template for “template” or “new from”, and one by its name", () => {
    expect(labels("template")).toEqual(["New from template: Packing", "New from template: Weekly shop"]);
    expect(labels("new from")).toEqual(["New from template: Packing", "New from template: Weekly shop"]);
    expect(labels("weekly")).toEqual(["New from template: Weekly shop"]);
    expect(templateSection("pack", templates)[0].commands[0]).toMatchObject({ kind: "run", run: { do: "template", id: "a", name: "Packing" } });
  });

  it("offers nothing with nothing typed, no templates, a loose match, or the feature hidden", () => {
    expect(labels("")).toEqual([]);
    expect(labels("template", [])).toEqual([]);
    expect(labels("template", null)).toEqual([]);
    expect(labels("pwk")).toEqual([]);
  });
});

describe("insertedLine", () => {
  const made = { ok: true as const, id: "x" as ItemId, title: "Packing", lines: 2 };
  it("says the lines and where the copy went", () => {
    expect(insertedLine({ ...made, on: null }, today)).toBe("“Packing” is added from its template with 2 lines, in the Inbox.");
    expect(insertedLine({ ...made, lines: 1, on: "2030-03-12" as LocalDate }, today)).toBe("“Packing” is added from its template with 1 line, planned for tomorrow.");
  });
});

describe("dayPageDate", () => {
  it("reads a Day page's date and nothing else", () => {
    expect(dayPageDate("/day/2030-03-14")).toBe("2030-03-14");
    expect(dayPageDate("/day/2030-03-14/grid")).toBe("2030-03-14");
    expect(dayPageDate("/today")).toBeNull();
    expect(dayPageDate("/day/2030-02-30")).toBeNull();
    expect(dayPageDate("/lists")).toBeNull();
  });
});
