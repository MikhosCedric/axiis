import type { LocalDate } from "@/domain/item";
import { parseLocalDate } from "@/lib/dates";
import { dayWords } from "@/features/inbox/model";
import type { InsertTemplateResult } from "./commands";

/** What the status line says once a template is in: its title, and the day it was planned for when it has one. */
export function insertedLine(result: Extract<InsertTemplateResult, { ok: true }>, today: LocalDate): string {
  const lines = result.lines === 1 ? "1 line" : `${result.lines} lines`;
  const where = result.on ? `, planned for ${dayWords(result.on, today)}` : ", in the Inbox";
  return `“${result.title}” is added from its template with ${lines}${where}.`;
}

/** The day a Day page shows, from its path (`/day/2030-03-14`), which an insert there is planned for; null on any other page. */
export function dayPageDate(pathname: string): LocalDate | null {
  const m = /^\/day\/(\d{4}-\d{2}-\d{2})(?:\/|$)/.exec(pathname);
  return m ? parseLocalDate(m[1]) : null;
}
