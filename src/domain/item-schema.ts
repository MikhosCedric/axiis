// The zod schemas for item fields, apart from `item.ts` so that the browser code that only needs the
// types and helpers does not load zod. zod/mini, not classic zod: the panel's repeat control reaches this.
import * as z from "zod/mini";
import { parseLocalDate } from "@/lib/dates";
import type { LocalDate } from "./item";

export const idSchema = z.uuid();

export const localDateSchema = z.pipe(
  z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),
  z.transform((s: string) => s as LocalDate),
);
/** A date the client asks to plan on: a real calendar date inside the span Axiis plans on. Stored rows use `localDateSchema`. */
export const planDateSchema = z.pipe(
  z.string().check(z.refine((s) => parseLocalDate(s) !== null)),
  z.transform((s: string) => s as LocalDate),
);
