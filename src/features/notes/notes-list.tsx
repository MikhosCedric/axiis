"use client";

import { EmptyState } from "@/components/empty-state";
import { NotesIcon } from "@/components/shell/icons";
import { quickNote } from "@/features/actions/quick-item";
import { useQuick } from "@/features/actions/context";
import { RowActions, rowProps } from "@/features/actions/row-actions";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AreaMark } from "@/components/area-mark";
import { PlusIcon, SearchIcon } from "./icons";
import { NOTES_PAGE_PARAM, type NoteRow, type NotesActions } from "./model";
import { reach } from "@/lib/reach";
import { PageHeader } from "@/components/shell/page-header";
import { FilterChips } from "@/features/filter/filter-chip";
import { GuideButton, NO_TOPICS } from "@/features/palette/guide";
import { useKeepFilter } from "@/features/filter/keep-filter";
import { NO_FILTER, type ViewFilter } from "@/features/filter/model";

const FILTER_DELAY_MS = 250;

/** The notes list: newest edit first, a quick "New note", and a search box that filters through full-text search. */
export function NotesList({
  rows,
  more = false,
  pages = 1,
  query,
  create,
  basePath = "/notes",
  filter = NO_FILTER,
  deleted,
  restore,
}: {
  rows: NoteRow[];
  /** More notes wait beyond these rows, so "Show more" has something to show. */
  more?: boolean;
  pages?: number;
  query: string;
  create: NotesActions["create"];
  basePath?: string;
  /** What the page narrowed its rows to; the rows passed in are already narrowed. */
  filter?: ViewFilter;
  /** The note just deleted from its own page, which can still be brought back from here. */
  deleted?: string;
  restore?: NotesActions["restore"];
}) {
  const router = useRouter();
  const quick = useQuick();
  const keep = useKeepFilter();
  const pathname = usePathname();
  const [draft, setDraft] = useState(query);
  const [error, setError] = useState<string | null>(null);
  const [creating, startCreate] = useTransition();
  const [brought, setBrought] = useState(false);
  const [filtering, startFilter] = useTransition();
  // Only a draft that differs from the address filters, so a mount (twice, under Strict Mode) never navigates.
  useEffect(() => {
    const q = draft.trim();
    if (q === query.trim()) return;
    const timer = setTimeout(() => {
      startFilter(() => router.replace(keep(q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname), { scroll: false }));
    }, FILTER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, query, pathname, router, keep]);

  function undoDelete() {
    if (!deleted || !restore) return;
    setError(null);
    startCreate(async () => {
      const result = await reach(restore([deleted]));
      if (result.ok) {
        setBrought(true);
        router.replace(keep(pathname), { scroll: false });
      } else setError(result.error);
    });
  }

  function newNote() {
    setError(null);
    startCreate(async () => {
      const result = await reach(create());
      if (result.ok) router.push(`${basePath}/${result.id}`);
      else setError(result.error);
    });
  }

  return (
    <div className="mx-auto max-w-[880px] px-4 pt-0.5 pb-16 rail:px-9 rail:pt-8">
      <PageHeader
        heading={<h1 className="headline">Notes</h1>}
        controls={
          <>
            <button
              type="button"
              onClick={newNote}
              disabled={creating}
              className="press inline-flex h-[38px] items-center gap-1.5 rounded-lg bg-ink pr-3.5 pl-3 font-medium text-paper hover:opacity-90 active:opacity-80 disabled:opacity-60 max-rail:h-9! max-rail:rounded-full max-rail:bg-press max-rail:text-ink pointer-coarse:h-11"
            >
              <PlusIcon />
              New note
            </button>
            <GuideButton topics={NO_TOPICS} />
          </>
        }
      >
        <FilterChips filter={filter} className="mt-2.5" />
      </PageHeader>

      <form role="search" action={pathname} onSubmit={(e) => e.preventDefault()} className="mt-4 max-rail:mt-2">
        <label htmlFor="notes-search" className="sr-only">
          Search notes
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3">
            <SearchIcon />
          </span>
          <input
            id="notes-search"
            name="q"
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={200}
            autoComplete="off"
            placeholder="Search notes"
            className="w-full rounded-xl border border-rule bg-sheet py-2.5 pr-3 pl-9 text-ink shadow-raise"
          />
        </div>
      </form>
      <p role="status" className="mt-1.5 min-h-5 text-[13px] text-ink-2">
        {error ??
          (deleted && restore && !brought ? (
            <>
              Note deleted.{" "}
              <button type="button" onClick={undoDelete} className="rounded font-medium text-ink underline decoration-accent underline-offset-3">
                Undo
              </button>
            </>
          ) : brought ? (
            "Note is back."
          ) : creating ? (
            "Making a note"
          ) : filtering ? (
            "Searching"
          ) : (
            ""
          ))}
      </p>

      {rows.length === 0 ? (
        <EmptyState icon={<NotesIcon />}>
          {query
            ? `Nothing matches “${query}”. Try fewer words, or search everything from the search page.`
            : "No notes yet. Start one when something is worth keeping, and link it to the tasks it belongs to."}
        </EmptyState>
      ) : (
        <ul className="surface mt-2 grid grid-cols-[minmax(0,1fr)] overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
          {rows.map((r) => {
            const patch = quick?.patched(r.id);
            if (patch?.hidden) return null;
            const title = patch?.title ?? r.title;
            const qi = quickNote({ id: r.id, title, areaId: r.areaId });
            const hooks = { onOpen: () => router.push(`${basePath}/${r.id}`), swipe: true };
            return (
            <li key={r.id} {...rowProps(quick, qi, hooks)} className="group/row relative border-b border-rule-soft">
              <Link href={`${basePath}/${r.id}`} data-quick-focus className="block rounded-md px-2 py-3 hover:bg-hover active:bg-press">
                <span className="block truncate font-medium text-ink">{title}</span>
                {r.firstLine && <span className="mt-0.5 block truncate text-ink-2">{r.firstLine}</span>}
                <span className="mt-1 block text-[13px] text-ink-3 tabular">
                  <AreaMark color={r.areaColor} className="mr-1.5 mb-px align-middle" />
                  {r.areaName ? `${r.areaName}, ${r.edited.charAt(0).toLowerCase()}${r.edited.slice(1)}` : r.edited}
                </span>
              </Link>
              <RowActions item={qi} hooks={hooks} className="absolute top-2 right-2 bg-[var(--card,var(--paper))]" />
            </li>
            );
          })}
        </ul>
      )}
      {more && <ShowMore pages={pages} />}
    </div>
  );
}

/** The same page with one more page of older notes; every other part of the address stays. */
function ShowMore({ pages }: { pages: number }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const next = new URLSearchParams(params.toString());
  next.set(NOTES_PAGE_PARAM, String(pages + 1));
  return (
    <p className="mt-5 print:hidden">
      <Link href={`${pathname}?${next.toString()}`} scroll={false} className="pill h-9 px-3">
        Show more
      </Link>
    </p>
  );
}
