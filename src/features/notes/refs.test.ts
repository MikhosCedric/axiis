import { describe, expect, it } from "vitest";
import { parseBody, type DocNode } from "./doc";
import { openRef, parseRef, referencedIds, refHref, REFS_MAX } from "./refs";

const ID = "0a1b2c3d-0000-4000-8000-00000000abcd";
const link = (href: string, text = "x"): DocNode => ({ type: "text", text, marks: [{ type: "link", attrs: { href } }] });
const doc = (...content: DocNode[]): DocNode => ({ type: "doc", content: [{ type: "paragraph", content }] });

describe("refHref and parseRef", () => {
  it("round-trip a note and the other types", () => {
    expect(refHref({ id: ID, type: "note" })).toBe(`/notes/${ID}`);
    expect(refHref({ id: ID, type: "task" })).toBe(`/today?item=${ID}`);
    expect(parseRef(refHref({ id: ID, type: "note" }))).toBe(ID);
    expect(parseRef(refHref({ id: ID, type: "event" }))).toBe(ID);
  });

  it("read nothing else as a reference", () => {
    for (const href of [
      `https://example.com/notes/${ID}`,
      `/notes/${ID}/extra`,
      "/notes/not-an-id",
      `/today?item=${ID}&x=1`,
      `/week?item=${ID}`,
      `javascript:/notes/${ID}`,
      "",
    ])
      expect(parseRef(href)).toBeNull();
  });
});

describe("referencedIds", () => {
  it("collects each referenced item once, in reading order, from any depth", () => {
    const other = "0a1b2c3d-0000-4000-8000-00000000ffff";
    const d: DocNode = {
      type: "doc",
      content: [
        { type: "paragraph", content: [link(`/notes/${ID}`), link("https://example.com")] },
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [{ type: "paragraph", content: [link(`/today?item=${other}`), link(`/notes/${ID}`)] }] }],
        },
      ],
    };
    expect(referencedIds(d)).toEqual([ID, other]);
    expect(referencedIds(null)).toEqual([]);
  });

  it("stops at the cap", () => {
    const ids = Array.from({ length: REFS_MAX + 5 }, (_, i) => `0a1b2c3d-0000-4000-8000-${String(i).padStart(12, "0")}`);
    expect(referencedIds(doc(...ids.map((id) => link(`/notes/${id}`))))).toHaveLength(REFS_MAX);
  });
});

describe("parseBody", () => {
  it("keeps an item reference and still drops unsafe and other in-app links", () => {
    const parsed = parseBody(doc(link(`/notes/${ID}`, "Garden"), link("javascript:alert(1)", "bad"), link("/settings", "rel")));
    if (!parsed.ok) throw new Error("did not parse");
    expect(parsed.doc.content?.[0].content?.map((n) => n.marks ?? [])).toEqual([[{ type: "link", attrs: { href: `/notes/${ID}` } }], [], []]);
  });
});

describe("openRef", () => {
  it("finds the words after an open [[ at the end", () => {
    expect(openRef("see [[")).toBe("");
    expect(openRef("see [[Gard")).toBe("Gard");
    expect(openRef("[[two words")).toBe("two words");
  });

  it("finds nothing once closed, broken by a bracket, too long, or absent", () => {
    expect(openRef("see [[Garden]]")).toBeNull();
    expect(openRef("see [Garden")).toBeNull();
    expect(openRef("see [[a[b")).toBeNull();
    expect(openRef(`[[${"x".repeat(81)}`)).toBeNull();
    expect(openRef("plain text")).toBeNull();
  });
});
