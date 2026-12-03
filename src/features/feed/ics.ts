import type { LocalDate } from "@/domain/item";
import { addDays } from "@/lib/dates";

/**
 * The calendar feed's serializer: a handful of VEVENTs as RFC 5545 text. Pure, no React, no I/O.
 * Times are written in UTC (`Z`), days as `VALUE=DATE`. Lines end in CRLF and are folded at 75 octets.
 */

/** When an event happens: a whole day, or a span of real time. */
export type IcsWhen = { kind: "date"; on: LocalDate } | { kind: "timed"; start: Date; end: Date };

/** The start of one occurrence of a repeating event: its day, or its instant. */
export type IcsInstance = LocalDate | Date;

export type IcsEvent = {
  uid: string;
  summary: string;
  categories: string[];
  when: IcsWhen;
  /** An RRULE value, without the `RRULE:` name. Its UNTIL must match the kind of `when`. */
  rrule?: string;
  /** Occurrences of `rrule` left out. */
  exdates?: IcsInstance[];
  /** On an override: the occurrence of the series with the same UID that this one replaces. */
  recurrenceId?: IcsInstance;
};

const CRLF = "\r\n";
const MAX_OCTETS = 75;
const encoder = new TextEncoder();

/** TEXT escaping (RFC 5545 3.3.11): backslash, semicolon and comma are escaped, line breaks become `\n`. */
export function escapeText(value: string): string {
  return (
    value
      .replace(/\r\n?/g, "\n")
      // Other control characters are not allowed in TEXT; a tab reads as a space.
      .replace(/\t/g, " ")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\n/g, "\\n")
  );
}

/**
 * Folds one content line so no physical line is longer than 75 octets (RFC 5545 3.1). Each continuation starts with
 * one space, which counts towards its 75. A line is cut only between characters, never inside a UTF-8 sequence.
 */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= MAX_OCTETS) return line;
  const parts: string[] = [];
  let current = "";
  let octets = 0;
  let limit = MAX_OCTETS;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (octets + size > limit) {
      parts.push(current);
      current = "";
      octets = 0;
      limit = MAX_OCTETS - 1;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** `20261201T093000Z`. */
export function formatUtc(at: Date): string {
  return (
    `${pad(at.getUTCFullYear(), 4)}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}` +
    `T${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}${pad(at.getUTCSeconds())}Z`
  );
}

/** `20261201`. */
export function formatDate(on: LocalDate): string {
  return on.replaceAll("-", "");
}

function instance(name: string, value: IcsInstance): string {
  return value instanceof Date ? `${name}:${formatUtc(value)}` : `${name};VALUE=DATE:${formatDate(value)}`;
}

function eventLines(event: IcsEvent, stamp: string): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${escapeText(event.uid)}`, `DTSTAMP:${stamp}`];
  if (event.recurrenceId !== undefined) lines.push(instance("RECURRENCE-ID", event.recurrenceId));
  if (event.when.kind === "date") {
    lines.push(instance("DTSTART", event.when.on), instance("DTEND", addDays(event.when.on, 1)));
  } else {
    lines.push(instance("DTSTART", event.when.start), instance("DTEND", event.when.end));
  }
  if (event.rrule) lines.push(`RRULE:${event.rrule}`);
  if (event.exdates && event.exdates.length > 0) {
    const dates = event.exdates[0] instanceof Date;
    const values = event.exdates.map((x) => (x instanceof Date ? formatUtc(x) : formatDate(x))).join(",");
    lines.push(dates ? `EXDATE:${values}` : `EXDATE;VALUE=DATE:${values}`);
  }
  lines.push(`SUMMARY:${escapeText(event.summary)}`);
  const categories = event.categories.filter((c) => c.trim() !== "");
  if (categories.length > 0) lines.push(`CATEGORIES:${categories.map(escapeText).join(",")}`);
  // A day-only item is a reminder of the day, not time taken out of it.
  lines.push(`TRANSP:${event.when.kind === "date" ? "TRANSPARENT" : "OPAQUE"}`);
  lines.push("END:VEVENT");
  return lines;
}

/** The whole calendar, as the body of a `text/calendar` response. */
export function serializeCalendar(events: IcsEvent[], { now, name }: { now: Date; name: string }): string {
  const stamp = formatUtc(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Axiis//Calendar feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    // Hints for how often to read it again; the response's Cache-Control says 15 minutes.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...events.flatMap((e) => eventLines(e, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}
