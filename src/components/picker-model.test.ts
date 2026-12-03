import { describe, expect, it } from "vitest";
import { isTypeaheadKey, pickerStep, typeahead } from "./picker-model";

describe("pickerStep", () => {
  it("moves down and up, wrapping at the ends", () => {
    expect(pickerStep("ArrowDown", 0, 3)).toBe(1);
    expect(pickerStep("ArrowDown", 2, 3)).toBe(0);
    expect(pickerStep("ArrowUp", 0, 3)).toBe(2);
    expect(pickerStep("ArrowUp", 2, 3)).toBe(1);
  });

  it("goes to the first and last with Home and End", () => {
    expect(pickerStep("Home", 2, 5)).toBe(0);
    expect(pickerStep("End", 0, 5)).toBe(4);
  });

  it("leaves other keys and an empty menu alone", () => {
    expect(pickerStep("ArrowLeft", 1, 3)).toBeNull();
    expect(pickerStep("a", 1, 3)).toBeNull();
    expect(pickerStep("ArrowDown", 0, 0)).toBeNull();
  });
});

describe("typeahead", () => {
  const labels = ["No area", "Work", "Home", "Health", "New area…", "Manage areas"];

  it("moves to the next entry starting with a letter, whatever the case", () => {
    expect(typeahead("w", 0, labels)).toBe(1);
    expect(typeahead("H", 0, labels)).toBe(2);
  });

  it("walks through the entries sharing a first letter, wrapping", () => {
    expect(typeahead("h", 2, labels)).toBe(3);
    expect(typeahead("h", 3, labels)).toBe(2);
    expect(typeahead("hhh", 3, labels)).toBe(2);
  });

  it("keeps the current entry while longer typing still matches it", () => {
    expect(typeahead("he", 3, labels)).toBe(3);
    expect(typeahead("hea", 2, labels)).toBe(3);
    expect(typeahead("new", 0, labels)).toBe(4);
  });

  it("starts from the top when nothing has focus", () => {
    expect(typeahead("n", -1, labels)).toBe(0);
  });

  it("finds nothing for a word no entry starts with", () => {
    expect(typeahead("z", 0, labels)).toBeNull();
    expect(typeahead("", 0, labels)).toBeNull();
    expect(typeahead("a", 0, [])).toBeNull();
  });
});

describe("isTypeaheadKey", () => {
  it("takes printable characters but not Space or named keys", () => {
    expect(isTypeaheadKey("w")).toBe(true);
    expect(isTypeaheadKey("1")).toBe(true);
    expect(isTypeaheadKey(" ")).toBe(false);
    expect(isTypeaheadKey("Enter")).toBe(false);
    expect(isTypeaheadKey("ArrowDown")).toBe(false);
  });
});
