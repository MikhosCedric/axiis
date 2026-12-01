import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { copiedWords, itemMarkdown, itemsMarkdown, type TextItem } from "./copy-text";

const d = (s: string) => s as LocalDate;
const today = d("2026-12-01");
const task = (over: Partial<TextItem> = {}): TextItem => ({ type: "task", title: "Call the plumber", done: false, dueOn: null, lines: [], ...over });

describe("itemMarkdown", () => {
  it("draws a task as a task list line, ticked once done", () => {
    expect(itemMarkdown(task(), today)).toBe("- [ ] Call the plumber");
    expect(itemMarkdown(task({ done: true }), today)).toBe("- [x] Call the plumber");
  });

  it("gives a note no box", () => {
    expect(itemMarkdown(task({ type: "note", title: "Q4 plan notes" }), today)).toBe("- Q4 plan notes");
  });

  it("says the due date in words, with the year only when it is not this one", () => {
    expect(itemMarkdown(task({ dueOn: d("2026-12-03") }), today)).toBe("- [ ] Call the plumber (due Thursday 3 December)");
    expect(itemMarkdown(task({ dueOn: d("2027-01-07") }), today)).toBe("- [ ] Call the plumber (due Thursday 7 January 2027)");
  });

  it("indents a checklist's lines under it", () => {
    const groceries = task({ type: "checklist", title: "Groceries", lines: [{ title: "Milk", done: true }, { title: "Eggs", done: false }] });
    expect(itemMarkdown(groceries, today)).toBe("- [ ] Groceries\n  - [x] Milk\n  - [ ] Eggs");
  });

  it("keeps a title with line breaks on one line", () => {
    expect(itemMarkdown(task({ title: "  Two\nlines " }), today)).toBe("- [ ] Two lines");
  });
});

describe("itemsMarkdown", () => {
  it("puts several items one after another as one list", () => {
    expect(itemsMarkdown([task({ title: "A" }), task({ title: "B", done: true })], today)).toBe("- [ ] A\n- [x] B");
  });
});

describe("copiedWords", () => {
  it("names one item, or counts many", () => {
    expect(copiedWords(1, "Groceries")).toBe("Groceries is copied as text.");
    expect(copiedWords(1)).toBe("1 item is copied as text.");
    expect(copiedWords(3)).toBe("3 items are copied as text.");
  });
});
