import { describe, expect, it } from "vitest";
import { missingColumn, silentError } from "./missing-column";
import { missingColumnBodies } from "./postgrest-stub";

describe("missingColumn", () => {
  it.each(Object.entries(missingColumnBodies))("knows PostgREST's %s body", (_code, body) => {
    expect(missingColumn(body("items", "archived_at"), "archived_at")).toBe(true);
    expect(missingColumn(body("items", "archived_at"), "estimate_minutes")).toBe(false);
  });

  it("looks through a wrapping error's cause", () => {
    const wrapped = new Error("items.listInbox failed", { cause: new Error("outer", { cause: missingColumnBodies["42703"]("items", "archived_at") }) });
    expect(missingColumn(wrapped, "archived_at")).toBe(true);
  });

  it("ignores other errors that mention the column", () => {
    expect(missingColumn({ code: "42501", message: "permission denied for column archived_at" }, "archived_at")).toBe(false);
    expect(missingColumn(null, "archived_at")).toBe(false);
  });
});

describe("silentError", () => {
  it("is true for a refused HEAD's error, wrapped or not", () => {
    expect(silentError({ message: "" })).toBe(true);
    expect(silentError(new Error("items.countInbox failed: ", { cause: { message: "" } }))).toBe(true);
  });

  it("is false for an error with a code or a message", () => {
    expect(silentError(missingColumnBodies["42703"]("items", "archived_at"))).toBe(false);
    expect(silentError({ message: "TypeError: fetch failed" })).toBe(false);
  });
});
