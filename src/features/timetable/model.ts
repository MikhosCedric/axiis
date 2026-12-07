// The timetable's pure rules: what a class is, which dates it falls on, which of them a break skips.
// No zod and no React, so the client loads it freely. The stored shapes' schemas live in `schema.ts`.
import type { AreaId, ItemId, LocalDate } from "@/domain/item";
import { sortWeekdays, type Weekday } from "@/domain/recurrence";
import { addDays, parseLocalDate } from "@/lib/dates";
import { weekdayOf } from "@/features/detail/repeat";

export const TIMETABLE_PATH = "/timetable";

/** As the database allows (migration 0023). */
export const TERM_DAYS_MAX = 400;
export const BREAKS_MAX = 30;
export const CLASSES_MAX = 60;
export const CLASS_NAME_MAX = 80;
export const ROOM_MAX = 40;
export const BREAK_NAME_MAX = 40;
/** Coursework a class can list (src/features/coursework). The 16 KB cap on the class list is checked when one is added. */
export const WORK_MAX = 150;

export type Term = { start: LocalDate; end: LocalDate };
export type Break = { from: LocalDate; to: LocalDate; name: string };
/** One task, checklist or note linked to a class as its coursework; `exam` marks a task that counts down. */
export type WorkLink = { id: ItemId; exam?: boolean };
/** Which series are classes, each one's room, and the coursework linked to it. The rest of a class is the series itself. */
export type ClassMeta = { id: ItemId; room: string; work?: WorkLink[] };
export type Stored = { term: Term; breaks: Break[]; classes: ClassMeta[] };

/** A class as the page shows it: the series read back, with its room. */
export type ClassView = {
  id: ItemId;
  name: string;
  room: string;
  days: Weekday[];
  /** Minutes past midnight on the wall clock, and how long it runs. */
  start: number;
  length: number;
  areaId: AreaId | null;
};

/** What a person fills in to make or change a class. */
export type ClassInput = { name: string; days: Weekday[]; start: number; length: number; room: string; areaId: AreaId | null };

export type TimetableView = { term: Term; breaks: Break[]; classes: ClassView[] };

/** The series title: the name, then the room when there is one, so a block on the grid says where. */
export function titleOf(name: string, room: string): string {
  return room ? `${name} · ${room}` : name;
}

/** The class name inside a series title; a title someone has since renamed is shown as it is. */
export function nameFrom(title: string, room: string): string {
  const tail = ` · ${room}`;
  return room && title.endsWith(tail) && title.length > tail.length ? title.slice(0, -tail.length) : title;
}

/** True when `on` is inside the term, both ends included. */
export const inTerm = (term: Term, on: LocalDate): boolean => on >= term.start && on <= term.end;

/** The first date on or after the term's start that is one of the class's weekdays, or null when none falls in the term. */
export function firstClassDate(days: readonly Weekday[], term: Term): LocalDate | null {
  if (days.length === 0) return null;
  let on = term.start;
  for (let i = 0; i < 7; i++, on = addDays(on, 1)) {
    if (days.includes(weekdayOf(on))) return on <= term.end ? on : null;
  }
  return null;
}

/** Every date the class meets in the term, in order. */
export function classDates(days: readonly Weekday[], term: Term): LocalDate[] {
  const out: LocalDate[] = [];
  for (let on = firstClassDate(days, term); on && on <= term.end; on = addDays(on, 1)) {
    if (days.includes(weekdayOf(on))) out.push(on);
  }
  return out;
}

/** True when a date falls in any break (a break's last day is included). */
export const inBreaks = (breaks: readonly Break[], on: LocalDate): boolean => breaks.some((b) => on >= b.from && on <= b.to);

/** The dates a class meets that a break takes away. */
export function skippedDates(days: readonly Weekday[], term: Term, breaks: readonly Break[]): LocalDate[] {
  return classDates(days, term).filter((on) => inBreaks(breaks, on));
}

/** Weekdays in the Monday-first order a rule stores them, with none twice. */
export const orderedDays = (days: readonly Weekday[]): Weekday[] => sortWeekdays([...new Set(days)]);

function span(start: LocalDate, end: LocalDate): number {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000;
}

/** Plain words for what is wrong with a term, or null when it is fine. */
export function termProblem(term: Term): string | null {
  if (!parseLocalDate(term.start) || !parseLocalDate(term.end)) return "Enter the term as two dates.";
  if (term.end < term.start) return "The term ends before it starts.";
  if (span(term.start, term.end) > TERM_DAYS_MAX) return "A term can run for up to 400 days.";
  return null;
}

/** Plain words for what is wrong with a break, or null. A break may sit anywhere in or around the term; it only skips what falls inside. */
export function breakProblem(b: Break): string | null {
  if (!parseLocalDate(b.from) || !parseLocalDate(b.to)) return "Enter the break as two dates.";
  if (b.to < b.from) return "The break ends before it starts.";
  if (span(b.from, b.to) > TERM_DAYS_MAX) return "A break can run for up to 400 days.";
  return null;
}

/** Breaks in date order. Overlapping ones are kept as they are, each its own named row. */
export const sortedBreaks = (breaks: readonly Break[]): Break[] => [...breaks].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));

/** Plain words for what is wrong with a class, or null. */
export function classProblem(input: ClassInput, term: Term): string | null {
  if (input.name.trim() === "") return "Give the class a name.";
  if (input.name.trim().length > CLASS_NAME_MAX) return `A class name can be up to ${CLASS_NAME_MAX} characters.`;
  if (input.room.trim().length > ROOM_MAX) return `A room can be up to ${ROOM_MAX} characters.`;
  if (input.days.length === 0) return "Pick at least one weekday.";
  if (!Number.isInteger(input.start) || input.start < 0 || input.start >= 1440) return "Enter a start time.";
  if (!Number.isInteger(input.length) || input.length < 1 || input.length > 1440) return "A class runs from 1 minute to 24 hours.";
  if (firstClassDate(input.days, term) === null) return "None of those weekdays falls inside the term.";
  return null;
}
