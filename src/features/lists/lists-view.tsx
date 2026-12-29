"use client";

import { renameKey, useQuick } from "@/features/actions/context";
import { RenameField, RowActions, rowProps } from "@/features/actions/row-actions";
import { startTransition, useId, useOptimistic, useRef, useState, type ReactNode } from "react";
import { ReorderHandle, ReorderHint, useReorder } from "@/components/reorder";
import { reorderChecklistsAction } from "@/features/order/actions";
import { reach } from "@/lib/reach";
import { AreaLabel } from "@/components/area-mark";
import { ProgressLine } from "@/components/progress-line";
import { DetailAside } from "@/features/detail/detail-aside";
import { useItemSelection } from "@/features/detail/use-item-selection";
import { CaptureField, type CaptureHandle } from "@/features/today/capture-field";
import type { ActionResult, CaptureResult } from "@/features/today/commands";
import { setDoneAction } from "@/features/today/actions";
import { DoneToggle, useDoneToggles, type SetDone } from "@/features/today/done-toggle";
import { Glyph } from "@/features/today/glyph";
import { RepeatMark } from "@/features/today/repeat-mark";
import { EmptyState } from "@/components/empty-state";
import { NewButton } from "@/components/new-button";
import { ListsIcon } from "@/components/shell/icons";
import { PageHeader } from "@/components/shell/page-header";
import { FilterChips } from "@/features/filter/filter-chip";
import { GuideButton, NO_TOPICS } from "@/features/palette/guide";
import { narrows, NO_FILTER, scopePrefix, type ViewFilter } from "@/features/filter/model";
import { archiveChecklistAction, captureChecklistAction, unarchiveChecklistAction } from "./actions";
import { archivable, listsSummary, progressShare, progressShort, progressWords, type ArchivedRow, type ListRow, type ListsData } from "./model";
import { TemplatePicker } from "@/features/templates/template-picker";

/** Every checklist, open first, with how far along each is. A row opens the detail panel, where its lines live. */
export function ListsView({
  data,
  detail,
  filter = NO_FILTER,
  capture = captureChecklistAction,
  setDone = setDoneAction,
  reorder = reorderChecklistsAction,
  archive = archiveChecklistAction,
  unarchive = unarchiveChecklistAction,
}: {
  data: ListsData;
  detail?: ReactNode;
  /** What the page narrowed its rows to; the rows passed in are already narrowed. */
  filter?: ViewFilter;
  /** Defaults to the server actions; the dev harness passes in-memory ones. */
  capture?: (title: string) => Promise<CaptureResult>;
  setDone?: SetDone;
  /** Stores the checklists in the order given; the dev harness passes an in-memory one. */
  reorder?: (ids: string[]) => Promise<ActionResult>;
  /** Archive and Unarchive for one checklist; the dev harness passes in-memory ones. */
  archive?: (id: string) => Promise<ActionResult>;
  unarchive?: (id: string) => Promise<ActionResult>;
}) {
  const { selectedParam, selectedId, select } = useItemSelection();
  const ticks = useDoneToggles(setDone);
  const [shown, arrange] = useOptimistic(data.rows, (rows, ids: string[]) => {
    const at = new Map(ids.map((id, i) => [id, i]));
    return [...rows].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
  });
  const [orderError, setOrderError] = useState<string | null>(null);
  // A narrowed page shows only some checklists, so a move there would say little about the whole order.
  const movable = !narrows(filter) && shown.length > 1;
  const order = useReorder({
    rows: movable ? shown : [],
    // Open checklists stay above done ones, as the page reads them.
    groupOf: (id) => (shown.find((r) => r.id === id)?.done ? "done" : "open"),
    onMove: (ids) => {
      setOrderError(null);
      startTransition(async () => {
        arrange(ids);
        const result = await reach(reorder(ids));
        if (!result.ok) setOrderError(result.error);
      });
    },
  });

  const field = useRef<CaptureHandle>(null);
  const startNew = () => field.current?.write("");

  // A new checklist opens beside the list at once, since its lines are the next thing to write.
  async function captureAndOpen(title: string): Promise<CaptureResult> {
    const result = await capture(title);
    if (result.ok) select(result.id);
    return result;
  }

  return (
    <div className={selectedParam ? "min-[1180px]:grid min-[1180px]:grid-cols-[minmax(0,1fr)_328px]" : ""}>
      <div className="mx-auto w-full max-w-[880px] min-w-0 px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
        <PageHeader
          heading={<h1 className="headline">Lists</h1>}
          controls={
            <span className="flex items-start gap-2">
              <TemplatePicker onMade={(id) => select(id)} />
              {data.rows.length > 0 && <NewButton onClick={startNew}>New checklist</NewButton>}
              <GuideButton topics={NO_TOPICS} />
            </span>
          }
          capture={
            <CaptureField
              handle={field}
              captureAction={captureAndOpen}
              label="New checklist"
              placeholder="Name a checklist, then add its lines"
              plans={false}
              screenStatus={
                <p role="status" className={ticks.status?.error ? "font-medium text-ink" : "text-ink-2"}>
                  {ticks.status?.text}
                </p>
              }
            />
          }
        >
          <p className="page-summary">
            {scopePrefix(filter)}
            {listsSummary(data.rows)}
          </p>
          <FilterChips filter={filter} className="mt-2.5" />
        </PageHeader>

        {data.rows.length > 0 ? (
          <ul className="surface overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0 mt-2">
            {shown.map((row) => {
              const done = ticks.isDone(row.id, row.done);
              return (
                <ListRowView
                  key={row.id}
                  row={{ ...row, done }}
                  selected={selectedId === row.id}
                  justDone={ticks.justDone === row.id}
                  onSelect={() => select(row.id)}
                  onToggleDone={() => ticks.toggle(row.id, row.title, !done)}
                  order={movable ? order : null}
                  archive={data.archived !== null && archivable(row) ? { put: archive, back: unarchive } : null}
                />
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={<ListsIcon />} action={<NewButton onClick={startNew}>New checklist</NewButton>}>
            No checklists here yet. Make one for groceries, packing or anything with parts to tick off.
          </EmptyState>
        )}
        {movable && <ReorderHint id={order.hintId} said={order.said} />}
        <p role="status" className="mt-2 text-[13px] text-ink-2 empty:hidden">
          {orderError}
        </p>
        {data.full && (
          <p className="mt-3 text-[13px] text-ink-3">Showing the first {data.rows.length}. Older done checklists may not be listed.</p>
        )}
        {data.archived && data.archived.length > 0 && <ArchivedLists rows={data.archived} unarchive={unarchive} />}
      </div>

      {selectedParam && <DetailAside pending={selectedId !== selectedParam}>{detail}</DetailAside>}
    </div>
  );
}

function ListRowView({
  row,
  selected,
  justDone,
  onSelect,
  onToggleDone,
  order,
  archive,
}: {
  row: ListRow;
  selected: boolean;
  justDone: boolean;
  onSelect: () => void;
  onToggleDone: () => void;
  /** Set while the rows can be moved by hand. */
  order: ReturnType<typeof useReorder> | null;
  /** Set when the row can be archived: the writes that put it away and bring it back. */
  archive: { put: (id: string) => Promise<ActionResult>; back: (id: string) => Promise<ActionResult> } | null;
}) {
  const metaId = useId();
  const quick = useQuick();
  const patch = quick?.patched(row.id);
  const title = patch?.title ?? row.title;
  const qi = { ...row.quick, title };
  const edge = order?.edge(row.id);
  const moves = order && edge ? { up: edge.first ? undefined : () => order.move(row.id, -1), down: edge.last ? undefined : () => order.move(row.id, 1) } : undefined;
  // Archive leaves at once and says where it went, with Undo, as Delete does.
  const shelve =
    archive && quick
      ? () =>
          quick.save(qi, { hidden: true }, () => archive.put(row.id), `Archived ${title}. It is under Archived, at the foot of Lists.`, () =>
            quick.save(qi, {}, () => archive.back(row.id), `${title} is back in Lists.`),
          )
      : undefined;
  const hooks = { onOpen: onSelect, onToggleDone: row.repeats ? undefined : onToggleDone, doneBox: !row.repeats, inlineRename: "lists", swipe: true, moves, archive: shelve };
  // The quietest ink is too faint to read on the accent wash of a selected row.
  const quiet = selected ? "text-ink-2" : "text-ink-3";
  if (patch?.hidden) return null;
  return (
    <li
      {...rowProps(quick, qi, hooks)}
      {...(order ? order.row(row.id) : {})}
      onKeyDown={(e) => {
        if (order?.rowKeyDown(e, row.id)) return;
        rowProps(quick, qi, hooks).onKeyDown?.(e);
      }}
      className={`group/row relative grid items-start gap-x-3 border-b border-rule-soft py-(--row-y) max-rail:py-2.5 ${order ? "grid-cols-[20px_var(--tick)_minmax(0,1fr)] max-rail:grid-cols-[var(--tick)_minmax(0,1fr)_28px]! rail:pointer-coarse:grid-cols-[24px_var(--tick)_minmax(0,1fr)_auto]" : "grid-cols-[var(--tick)_minmax(0,1fr)] pointer-coarse:grid-cols-[var(--tick)_minmax(0,1fr)_auto]"} ${selected ? "row-selected" : ""}`}
    >
      {order && <ReorderHandle {...order.handle({ id: row.id, title })} className="-ml-1 !w-5 rail:pointer-coarse:-ml-3 pointer-coarse:!w-11 max-rail:order-last max-rail:-ml-2.5 max-rail:self-center" />}
      {/* A repeating checklist is ticked one day at a time, on that day. */}
      {row.repeats ? (
        <span className="grid h-6 place-items-center">
          <Glyph type="checklist" state={row.done ? "done" : "planned"} />
        </span>
      ) : (
        <span className="-my-1 grid place-items-center">
          <DoneToggle type="checklist" title={title} done={row.done} justDone={justDone} onToggle={onToggleDone} />
        </span>
      )}
      <div className="min-w-0">
        {quick?.renaming === renameKey("lists", row.id) ? (
          <RenameField item={qi} className="font-medium" />
        ) : (
        <button
          type="button"
          data-quick-focus
          aria-pressed={selected}
          aria-describedby={metaId}
          onClick={onSelect}
          className={`cursor-pointer rounded text-left tap-y break-words hover:underline ${row.done ? `font-normal ${quiet}` : "font-medium text-ink"}`}
        >
          {title}
          {row.repeats && (
            <>
              <RepeatMark className={`ml-1.5 ${quiet}`} />
              <span className="sr-only">, repeats</span>
            </>
          )}
          {row.done && <span className="sr-only">, done</span>}
        </button>
        )}
        {row.left && !row.done && <p className={`mt-0.5 truncate text-[13px] ${selected ? "text-ink" : "text-ink-2"}`}>{row.left}</p>}
        <p id={metaId} className={`mt-1 mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${quiet}`}>
          {row.progress && (
            <span className="flex items-center gap-2">
              <ProgressLine share={progressShare(row.progress)} className="w-20 max-rail:hidden" />
              <span className="tabular" aria-hidden="true">{progressShort(row.progress)}</span>
              <span className="sr-only">{progressWords(row.progress)}</span>
            </span>
          )}
          {row.when && <span className="tabular">{row.when}</span>}
          {row.area && <AreaLabel name={row.area} color={row.areaColor} />}
        </p>
      </div>
      <RowActions item={qi} hooks={hooks} className="quick-over" />
    </li>
  );
}

/**
 * Checklists put away: folded shut at the foot of the page, since they are finished with. Each can come
 * back, lines and all. They are not in any view, but Search still finds them.
 */
function ArchivedLists({ rows, unarchive }: { rows: ArchivedRow[]; unarchive: (id: string) => Promise<ActionResult> }) {
  const headingId = useId();
  const [status, setStatus] = useState<string | null>(null);
  const [gone, setGone] = useOptimistic<string[], string>([], (ids, id) => [...ids, id]);

  function bringBack(row: ArchivedRow) {
    setStatus(null);
    startTransition(async () => {
      setGone(row.id);
      const result = await reach(unarchive(row.id));
      setStatus(result.ok ? `${row.title} is back in Lists.` : result.error);
    });
  }

  const shown = rows.filter((r) => !gone.includes(r.id));
  return (
    <section aria-labelledby={headingId} className="mt-8">
      <details className="group/archived">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-md py-1 pr-2 text-[13px] font-medium text-ink-2 hover:text-ink pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
          <svg aria-hidden="true" viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="transition-transform motion-reduce:transition-none group-open/archived:rotate-90">
            <path d="M6 4l4 4-4 4" />
          </svg>
          <span id={headingId}>
            Archived <span className="tabular text-ink-3">{shown.length}</span>
          </span>
        </summary>
        <p className="mt-1 max-w-[60ch] text-[13px] text-ink-2">Put away, not deleted. Search still finds them.</p>
        {shown.length > 0 && (
          <ul className="surface mt-2 overflow-hidden px-3 py-1 [&_li:last-child]:border-b-0">
            {shown.map((row) => (
              <li key={row.id} className="flex items-center gap-3 border-b border-rule-soft py-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-ink-2">{row.title}</p>
                  <p className="mt-0.5 text-xs text-ink-3">{progressWords(row.progress)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => bringBack(row)}
                  aria-label={`Unarchive ${row.title}`}
                  className="flex-none rounded-full bg-hover px-2.5 py-1 text-[13px] font-medium text-ink hover:bg-press active:bg-press pointer-coarse:min-h-11"
                >
                  Unarchive
                </button>
              </li>
            ))}
          </ul>
        )}
      </details>
      <p role="status" className="mt-2 text-[13px] text-ink-2 empty:hidden">
        {status}
      </p>
    </section>
  );
}
