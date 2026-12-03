/**
 * Recognises PostgREST's answer to a request that names a column the database does not have yet, so a repo can
 * run the request again without it and the app keeps working when it is deployed before its migration.
 *
 * - `42703`: Postgres's "column does not exist", for a column in `select`, a filter (`archived_at=is.null`),
 *   an `or=(...)` filter or an `order`. The message reads `column items.archived_at does not exist`.
 * - `PGRST204`: "column not in the schema cache", for a column in a write's body.
 * - `PGRST100`: PostgREST could not parse the select, filter or order; it names the column in its message or details.
 */
const MISSING_COLUMN = new Set(["42703", "PGRST204", "PGRST100"]);
const MAX_DEPTH = 4;

/** The error and each `cause` under it: a repo wraps PostgREST's error object in its own `Error`. */
function* chain(error: unknown): Generator<Record<string, unknown>> {
  let e = error;
  for (let depth = 0; e && typeof e === "object" && depth < MAX_DEPTH; depth++) {
    yield e as Record<string, unknown>;
    e = (e as { cause?: unknown }).cause;
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** True when the error, or one it wraps, says `column` is missing. */
export function missingColumn(error: unknown, column: string): boolean {
  for (const e of chain(error)) {
    if (!MISSING_COLUMN.has(text(e.code))) continue;
    if ([e.message, e.details, e.hint].some((part) => text(part).includes(column))) return true;
  }
  return false;
}

/**
 * True for an error that says nothing: no code and an empty message. That is what a refused `HEAD` request
 * (a `count` with `head: true`) gives, because the answer has no body to carry PostgREST's error. The caller
 * must ask again with a `GET` to learn why.
 */
export function silentError(error: unknown): boolean {
  let last: Record<string, unknown> | null = null;
  for (const e of chain(error)) last = e;
  return last !== null && text(last.code) === "" && text(last.message).trim() === "";
}
