import { describe, expect, it } from "vitest";
import { leavingHref, OWN_FLUSH, type LeavingClick } from "./leave";

const HERE = "https://axiis.test/notes/abc";

function link(attrs: Record<string, string>) {
  const a = {
    getAttribute: (name: string) => attrs[name] ?? null,
    hasAttribute: (name: string) => name in attrs,
  };
  return { closest: (selector: string) => (selector === "a[href]" && "href" in attrs ? a : null) } as unknown as EventTarget;
}

function click(target: EventTarget | null, extra: Partial<LeavingClick> = {}): LeavingClick {
  return { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, target, ...extra };
}

describe("leavingHref", () => {
  it("names the in-app page a plain click on a link opens", () => {
    expect(leavingHref(click(link({ href: "/week?area=a1" })), HERE)).toBe("/week?area=a1");
    expect(leavingHref(click(link({ href: "https://axiis.test/today" })), HERE)).toBe("/today");
  });

  it("lets the browser keep a new tab, a download, another site and a click on no link", () => {
    expect(leavingHref(click(link({ href: "/today" }), { metaKey: true }), HERE)).toBeNull();
    expect(leavingHref(click(link({ href: "/today" }), { ctrlKey: true }), HERE)).toBeNull();
    expect(leavingHref(click(link({ href: "/today" }), { button: 1 }), HERE)).toBeNull();
    expect(leavingHref(click(link({ href: "/today", target: "_blank" })), HERE)).toBeNull();
    expect(leavingHref(click(link({ href: "/export", download: "" })), HERE)).toBeNull();
    expect(leavingHref(click(link({ href: "https://example.com/page" })), HERE)).toBeNull();
    expect(leavingHref(click(link({})), HERE)).toBeNull();
    expect(leavingHref(click(null), HERE)).toBeNull();
  });

  it("leaves alone a click already handled and a link that saves for itself", () => {
    expect(leavingHref(click(link({ href: "/today" }), { defaultPrevented: true }), HERE)).toBeNull();
    expect(leavingHref(click(link({ href: "/notes", [OWN_FLUSH]: "" })), HERE)).toBeNull();
  });

  it("does not hold a jump within the page", () => {
    expect(leavingHref(click(link({ href: "#main" })), HERE)).toBeNull();
    expect(leavingHref(click(link({ href: "/notes#top" })), HERE)).toBe("/notes#top");
  });
});
