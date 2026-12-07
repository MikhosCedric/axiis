import { z } from "zod";
import type { LocalDate } from "@/domain/item";
import { parseLocalDate } from "@/lib/dates";
import { BREAK_NAME_MAX, BREAKS_MAX, CLASSES_MAX, ROOM_MAX, WORK_MAX, type Break, type ClassMeta, type Stored } from "./model";

const date = z.string().transform((raw, ctx): LocalDate => {
  const on = parseLocalDate(raw);
  if (!on) ctx.addIssue({ code: "custom", message: "not a date" });
  return on ?? ("1970-01-01" as LocalDate);
});

export const breakSchema = z.object({ from: date, to: date, name: z.string().trim().max(BREAK_NAME_MAX) });
export const breaksSchema = z.array(breakSchema).max(BREAKS_MAX);
export const workLinkSchema = z.object({ id: z.uuid(), exam: z.boolean().optional() });
export const classMetaSchema = z.object({ id: z.uuid(), room: z.string().trim().max(ROOM_MAX), work: z.array(workLinkSchema).max(WORK_MAX).optional() });
export const classesSchema = z.array(classMetaSchema).max(CLASSES_MAX);

/** A row as the database returns it, read once into the domain shape. */
export const storedRow = z
  .object({ term_start: date, term_end: date, breaks: breaksSchema, classes: classesSchema })
  .transform((r): Stored => ({ term: { start: r.term_start, end: r.term_end }, breaks: r.breaks as Break[], classes: r.classes as ClassMeta[] }));
