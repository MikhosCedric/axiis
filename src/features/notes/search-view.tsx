import Link from "next/link";
import { QUERY_MAX } from "./commands";
import { BackLink } from "@/components/back-link";
import { splitTagTerms } from "@/features/tags/model";
import { SearchIcon } from "./icons";
import { SEARCH_PAGE_PARAM, searchCountLine, type SearchRow } from "./model";
import { SearchResult } from "./search-result";

/**
 * Results across every item type. A plain GET form, so it works before any script loads; "Show more" is a link to
 * the same search with one more page, so it works without script too.
 */
export function SearchView({
  query,
  rows,
  more = false,
  pages = 1,
  basePath = "/search",
}: {
  query: string;
  rows: SearchRow[];
  /** More matches are left past these rows. */
  more?: boolean;
  /** How many pages of results the rows are. */
  pages?: number;
  basePath?: string;
}) {
  return (
    <div className="mx-auto max-w-[880px] px-4 pt-0.5 pb-16 rail:px-9 rail:pt-8">
      <BackLink />
      <h1 className="mt-2 headline">Search</h1>
      <form role="search" action={basePath} className="mt-6 flex gap-2">
        <label htmlFor="search-q" className="sr-only">
          Search everything
        </label>
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3">
            <SearchIcon />
          </span>
          <input
            id="search-q"
            name="q"
            type="search"
            defaultValue={query}
            autoFocus={!query}
            maxLength={QUERY_MAX}
            autoComplete="off"
            placeholder="Tasks, notes, checklists"
            enterKeyHint="search"
            className="w-full rounded-[14px] border border-field bg-sheet py-2.5 pr-3 pl-9 text-ink"
          />
        </div>
        {/* A phone's keyboard has its own Search key. */}
        <button type="submit" className="rounded-full bg-ink px-4 font-medium text-paper hover:opacity-90 max-rail:not-focus:sr-only">
          Search
        </button>
      </form>

      {!query ? (
        <p className="mt-6 max-w-[52ch] text-ink-2">
          Search finds words in titles and inside notes. Put a phrase in quotes, a minus before a word to leave it out, or
          #name to keep to one tag.
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-6 max-w-[52ch] text-ink-2">Nothing matches “{query}”. Try fewer words.</p>
      ) : (
        <>
          <p className="mt-6 text-[13px] text-ink-3">
            {searchCountLine(rows.length, more, splitTagTerms(query).text !== "")}
          </p>
          <ul className="surface mt-2 grid grid-cols-[minmax(0,1fr)] overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
            {rows.map((r) => (
              <SearchResult key={r.id} row={r} />
            ))}
          </ul>
          {more && (
            <p className="mt-5 print:hidden">
              <Link
                href={`${basePath}?${new URLSearchParams({ q: query, [SEARCH_PAGE_PARAM]: String(pages + 1) }).toString()}`}
                scroll={false}
                className="pill h-9 px-3"
              >
                Show more
              </Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}
