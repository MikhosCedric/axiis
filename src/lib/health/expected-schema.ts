/**
 * What the deployed code reads from the database, checked by GET /api/health (src/lib/health/check.ts).
 *
 * When a migration in supabase/migrations adds a column, table or function that the app reads, add a line here in the
 * same pull request. Then /api/health answers 503 on any deploy whose database lacks it, which is how a
 * deploy that runs ahead of its migration shows up before a user opens the app.
 *
 * `rpc` arguments are the full signature the app calls, so an older overload does not count as present. They
 * are harmless values: anon may not run these functions, and the check only needs to learn that they exist.
 */
export type SchemaExpectation =
  | { kind: "column"; table: string; column: string; migration: string }
  | { kind: "table"; table: string; migration: string }
  | { kind: "rpc"; fn: string; args: Record<string, string | number>; migration: string };

export const EXPECTED_SCHEMA: readonly SchemaExpectation[] = [
  {
    kind: "rpc",
    fn: "open_counts_by_area",
    args: { p_from: "2000-01-01T00:00:00Z", p_to: "2000-01-02T00:00:00Z", p_date: "2000-01-01" },
    migration: "0015_open_counts_by_area",
  },
  { kind: "table", table: "calendar_feeds", migration: "0017_calendar_feeds" },
  { kind: "column", table: "items", column: "estimate_minutes", migration: "0018_item_estimates" },
  { kind: "table", table: "templates", migration: "0019_templates" },
  { kind: "column", table: "items", column: "archived_at", migration: "0020_archive" },
  { kind: "column", table: "areas", column: "archived_at", migration: "0020_archive" },
  { kind: "table", table: "goals", migration: "0025_goals" },
  { kind: "table", table: "goal_items", migration: "0025_goals" },
  { kind: "rpc", fn: "search_items", args: { p_query: "", p_limit: 1, p_offset: 0 }, migration: "0021_search_paging" },
  { kind: "column", table: "items", column: "countdown_pinned_at", migration: "0024_countdowns" },
  { kind: "table", table: "timetables", migration: "0023_timetable" },
  { kind: "table", table: "push_subscriptions", migration: "0026_phone_reminders" },
  { kind: "rpc", fn: "due_reminders", args: { p_secret: "" }, migration: "0026_phone_reminders" },
];

/** A short name for one expectation, as /api/health lists the missing ones. */
export function expectationName(e: SchemaExpectation): string {
  if (e.kind === "column") return `${e.table}.${e.column}`;
  if (e.kind === "table") return e.table;
  return `${e.fn}()`;
}
