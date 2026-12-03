import { describe, expect, it } from "vitest";
import { payloadBytes, pickTemplate, templateCommand, templatePayloadSchema } from "./template";

const named = (...names: string[]) => names.map((name) => ({ name }));

describe("templateCommand", () => {
  it("reads the name after /t, and nothing else as a template insert", () => {
    expect(templateCommand("/t packing")).toBe("packing");
    expect(templateCommand("  /T  Weekly shop ")).toBe("Weekly shop");
    expect(templateCommand("/t")).toBe("");
    expect(templateCommand("/today")).toBeNull();
    expect(templateCommand("buy /t milk")).toBeNull();
  });
});

describe("pickTemplate", () => {
  const all = named("Packing for Lisbon", "Packing", "Weekly shop", "Café run");
  it("prefers an exact name, then a start, then a part, in any case and accent", () => {
    expect(pickTemplate(all, "packing")?.name).toBe("Packing");
    expect(pickTemplate(all, "week")?.name).toBe("Weekly shop");
    expect(pickTemplate(all, "lisbon")?.name).toBe("Packing for Lisbon");
    expect(pickTemplate(all, "cafe")?.name).toBe("Café run");
    expect(pickTemplate(all, "garden")).toBeNull();
    expect(pickTemplate(all, " ")).toBeNull();
  });
});

describe("the payload", () => {
  it("parses the app's own shape and refuses anything else", () => {
    const ok = { title: "Packing", type: "checklist", areaId: null, tags: ["travel"], lines: [{ title: "Passport" }] };
    expect(templatePayloadSchema.parse(ok)).toEqual(ok);
    expect(templatePayloadSchema.safeParse({ ...ok, type: "note" }).success).toBe(false);
    expect(templatePayloadSchema.safeParse({ ...ok, lines: Array.from({ length: 51 }, () => ({ title: "x" })) }).success).toBe(false);
    expect(templatePayloadSchema.safeParse({ ...ok, lines: [{ title: " " }] }).success).toBe(false);
  });

  it("counts its size as jsonb text does, a space after each colon and comma", () => {
    const p = templatePayloadSchema.parse({ title: "a", type: "task", areaId: null, tags: [], lines: [] });
    // {"title": "a", "type": "task", "areaId": null, "tags": [], "lines": []}
    expect(payloadBytes(p)).toBe(`{"title": "a", "type": "task", "areaId": null, "tags": [], "lines": []}`.length);
  });
});
