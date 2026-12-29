"use client";

import { EmptyState } from "@/components/empty-state";
import { DueIcon } from "@/components/shell/icons";
import Link from "next/link";
import type { ReactNode } from "react";
import { AreaLabel } from "@/components/area-mark";
import { PageHeader } from "@/components/shell/page-header";
import { DetailAside } from "@/features/detail/detail-aside";
import { useItemSelection } from "@/features/detail/use-item-selection";
import { FilterChips } from "@/features/filter/filter-chip";
import { NO_FILTER, scopePrefix, type ViewFilter } from "@/features/filter/model";
import { GuideButton, NO_TOPICS } from "@/features/palette/guide";
import type { CountdownsData } from "./commands";
import { countdownsSummary, type CountdownRow } from "./model";
import { usePin, type SetCountdown } from "./use-pin";

/**
 * Every pinned item, soonest first, with how long is left. A day that has gone leaves the list above and waits under
 * "Past", quietly, until it is removed; nothing there says anything about being late.
 */
export function CountdownsView({
  data,
  detail,
  filter = NO_FILTER,
  set,
}: {
  data: CountdownsData;
  detail?: ReactNode;
  filter?: ViewFilter;
  /** Defaults to the server action; the dev harness passes an in-memory one. */
  set?: SetCountdown;
}) {
  const { selectedParam, selectedId, select } = useItemSelection();
  const { change, status } = usePin(set);

  return (
    <div className={selectedParam ? "min-[1180px]:grid min-[1180px]:grid-cols-[minmax(0,1fr)_328px]" : ""}>
      <div className="mx-auto w-full max-w-[880px] min-w-0 px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
        <PageHeader heading={<h1 className="headline">Countdowns</h1>} controls={<GuideButton topics={NO_TOPICS} />}>
          <p className="page-summary">
            {scopePrefix(filter)}
            {data.ready ? countdownsSummary(data) : "Not available yet."}
          </p>
          <FilterChips filter={filter} className="mt-2.5" />
        </PageHeader>
        <p role="status" className="mt-4 flex items-center gap-2 text-[13px] text-ink-2 empty:hidden">
          {status?.text}
          {status?.undo && (
            <button type="button" onClick={status.undo} className="font-medium underline underline-offset-2">
              Undo
            </button>
          )}
        </p>

        {!data.ready ? (
          <p className="mt-2 max-w-[52ch] text-ink-2">Countdowns need a database update that has not been applied yet. Everything else works as before.</p>
        ) : data.upcoming.length === 0 && data.ended.length === 0 ? (
          <EmptyState
            icon={<DueIcon />}
            action={
              <Link href="/due" className="pill h-9 px-3.5">
                See what is due
              </Link>
            }
          >
            Pin an exam, a deadline or a trip from its details, or from its More menu, and it shows up here and on Today.
          </EmptyState>
        ) : (
          <>
            {data.upcoming.length > 0 && (
              <ul className="surface mt-4 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0" aria-label="Countdowns">
                {data.upcoming.map((row) => (
                  <Line key={row.id} row={row} selected={selectedId === row.id} onSelect={() => select(row.id)} onUnpin={() => change(row.id, row.title, false)} label="Unpin" />
                ))}
              </ul>
            )}
            {data.ended.length > 0 && (
              <section aria-labelledby="countdowns-past" className="mt-8">
                <h2 id="countdowns-past" className="mb-2 font-display text-lg leading-[1.25] font-medium text-ink-2">
                  Past
                </h2>
                <ul className="surface overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
                  {data.ended.map((row) => (
                    <Line key={row.id} row={row} past selected={selectedId === row.id} onSelect={() => select(row.id)} onUnpin={() => change(row.id, row.title, false)} label="Remove" />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      {selectedParam && <DetailAside pending={selectedId !== selectedParam}>{detail}</DetailAside>}
    </div>
  );
}

/** How long is left, as the thing the eye lands on: the number over its words, or "Today" and "Tomorrow" on their own. */
function DaysLeft({ row }: { row: CountdownRow }) {
  if (row.days < 2) return <p className="w-16 flex-none text-center text-[13px] font-medium text-ink">{row.words.charAt(0).toUpperCase() + row.words.slice(1)}</p>;
  const [number, ...rest] = row.words.split(" ");
  return (
    <p className="w-16 flex-none text-center text-[11px] leading-tight text-ink-2">
      <span className="block font-display text-[26px] leading-none font-medium text-ink tabular">{number}</span> {rest.join(" ")}
    </p>
  );
}

function Line({
  row,
  past = false,
  selected,
  onSelect,
  onUnpin,
  label,
}: {
  row: CountdownRow;
  past?: boolean;
  selected: boolean;
  onSelect: () => void;
  onUnpin: () => void;
  label: "Unpin" | "Remove";
}) {
  const quiet = selected ? "text-ink-2" : "text-ink-3";
  return (
    <li className={`flex items-center gap-3 border-b border-rule-soft ${past ? "py-(--row-y)" : "py-3"} ${selected ? "row-selected" : ""}`}>
      {!past && <DaysLeft row={row} />}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
          className={`tap-y cursor-pointer rounded text-left break-words hover:underline ${past ? `font-normal ${quiet}` : "font-medium text-ink"}`}
        >
          {row.title}
        </button>
        <p className={`mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular ${quiet}`}>
          <span>{row.date}</span>
          {row.area && <AreaLabel name={row.area} color={row.areaColor} />}
        </p>
      </div>
      <button type="button" onClick={onUnpin} className="pill h-8 flex-none px-3 text-xs">
        {label}
        <span className="sr-only"> {row.title}</span>
      </button>
    </li>
  );
}
