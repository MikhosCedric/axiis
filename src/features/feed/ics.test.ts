import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { escapeText, foldLine, formatUtc, serializeCalendar, type IcsEvent } from "./ics";

const octets = (s: string) => new TextEncoder().encode(s).length;
const now = new Date("2026-12-01T08:00:00Z");
const d = (s: string) => s as LocalDate;

describe("escapeText", () => {
  it("escapes backslash, semicolon and comma, and writes line breaks as \\n", () => {
    expect(escapeText("a\\b;c,d\ne\r\nf\rg")).toBe("a\\\\b\\;c\\,d\\ne\\nf\\ng");
  });

  it("drops control characters and reads a tab as a space", () => {
    expect(escapeText("one\ttwo\u0007three\u007f")).toBe("one twothree");
  });
});

describe("foldLine", () => {
  it("leaves a line of 75 octets alone", () => {
    const line = "x".repeat(75);
    expect(foldLine(line)).toBe(line);
  });

  it("folds longer lines so no physical line passes 75 octets, each continuation starting with one space", () => {
    const line = `SUMMARY:${"abcdefghij".repeat(20)}`;
    const folded = foldLine(line);
    const physical = folded.split("\r\n");
    expect(physical.length).toBe(3);
    for (const p of physical) expect(octets(p)).toBeLessThanOrEqual(75);
    for (const p of physical.slice(1)) expect(p.startsWith(" ")).toBe(true);
    // Unfolding (removing CRLF + one space) gives the line back.
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });

  it("never cuts inside a multi-byte character", () => {
    const line = `SUMMARY:${"é日🙂".repeat(30)}`;
    const folded = foldLine(line);
    for (const p of folded.split("\r\n")) {
      expect(octets(p)).toBeLessThanOrEqual(75);
      expect(p).not.toContain("�");
    }
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("serializeCalendar", () => {
  const timed: IcsEvent = {
    uid: "a@axiis",
    summary: "Dentist, then lunch; bring card",
    categories: ["Health"],
    when: { kind: "timed", start: new Date("2026-12-03T09:30:00Z"), end: new Date("2026-12-03T10:15:00Z") },
  };

  it("writes a calendar with CRLF endings, UTC times and the required properties", () => {
    const text = serializeCalendar([timed], { now, name: "Axiis" });
    expect(text.endsWith("\r\n")).toBe(true);
    expect(text.split("\r\n").filter((l) => l !== "" && !/^[A-Z-]+[:;]/.test(l) && !l.startsWith(" "))).toEqual([]);
    expect(text).toContain("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Axiis//Calendar feed//EN");
    expect(text).toContain("UID:a@axiis\r\nDTSTAMP:20261201T080000Z\r\nDTSTART:20261203T093000Z\r\nDTEND:20261203T101500Z");
    expect(text).toContain("SUMMARY:Dentist\\, then lunch\\; bring card");
    expect(text).toContain("CATEGORIES:Health");
    expect(text).toContain("TRANSP:OPAQUE");
    expect(text.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });

  it("writes a day-only item as an all-day event ending the next day, across a month and a year", () => {
    const text = serializeCalendar([{ uid: "b@axiis", summary: "Pay rent", categories: [], when: { kind: "date", on: d("2026-12-31") } }], { now, name: "Axiis" });
    expect(text).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101");
    expect(text).toContain("TRANSP:TRANSPARENT");
    expect(text).not.toContain("CATEGORIES");
  });

  it("writes RRULE, EXDATE and RECURRENCE-ID in the form of DTSTART", () => {
    const text = serializeCalendar(
      [
        { ...timed, rrule: "FREQ=DAILY;UNTIL=20261210T093000Z", exdates: [new Date("2026-12-05T09:30:00Z"), new Date("2026-12-06T09:30:00Z")] },
        { ...timed, recurrenceId: new Date("2026-12-04T09:30:00Z"), when: { kind: "timed", start: new Date("2026-12-04T11:00:00Z"), end: new Date("2026-12-04T12:00:00Z") } },
        { uid: "c@axiis", summary: "Water plants", categories: [], when: { kind: "date", on: d("2026-12-01") }, rrule: "FREQ=WEEKLY;WKST=MO;UNTIL=20270101", exdates: [d("2026-12-08")] },
        { uid: "c@axiis", summary: "Water plants", categories: [], when: { kind: "date", on: d("2026-12-16") }, recurrenceId: d("2026-12-15") },
      ],
      { now, name: "Axiis" },
    );
    expect(text).toContain("RRULE:FREQ=DAILY;UNTIL=20261210T093000Z\r\nEXDATE:20261205T093000Z,20261206T093000Z");
    expect(text).toContain("RECURRENCE-ID:20261204T093000Z\r\nDTSTART:20261204T110000Z");
    expect(text).toContain("EXDATE;VALUE=DATE:20261208");
    expect(text).toContain("RECURRENCE-ID;VALUE=DATE:20261215\r\nDTSTART;VALUE=DATE:20261216");
  });

  it("escapes area names in CATEGORIES and folds a long title", () => {
    const text = serializeCalendar([{ ...timed, summary: "word ".repeat(40).trim(), categories: ["Home, garden"] }], { now, name: "Axiis" });
    expect(text).toContain("CATEGORIES:Home\\, garden");
    for (const line of text.split("\r\n")) expect(octets(line)).toBeLessThanOrEqual(75);
  });

  it("formats instants in UTC with seconds", () => {
    expect(formatUtc(new Date("2027-03-28T01:05:09.500Z"))).toBe("20270328T010509Z");
  });
});
