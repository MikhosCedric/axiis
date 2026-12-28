"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AreaLabel } from "@/components/area-mark";
import { PageHeader } from "@/components/shell/page-header";
import type { LocalDate } from "@/domain/item";
import { focusNeighbour, useQuick, type Quick, type RowHooks } from "@/features/actions/context";
import { rowProps } from "@/features/actions/row-actions";
import { isTypingTarget } from "@/features/day/nav";
import { SELECTED_ITEM_PARAM } from "@/features/day/types";
import { dayWords } from "@/features/inbox/model";
import { formatDayHeading } from "@/features/today/format";
import { formatWeekHeading } from "@/features/week/model";
import { reach } from "@/lib/reach";
import type { ReviewData } from "./commands";
import { countLine, doneLine, loadLine, neighbours, REVIEW_STEPS, STEP_LABEL, stepHref, type ReviewRow } from "./model";

type Choice = { on: LocalDate; label: string };

const card = "surface overflow-hidden px-3 py-1.5 [&>li:last-child]:border-b-0";
const rowLine = "border-b border-rule-soft py-(--row-y)";
const action = "pill h-8 px-3";

/**
 * The weekly review: one step per screen, Back and Next at its foot, `[` and `]` from the keyboard. Each step's
 * choices are the row actions every other list uses (plan, Inbox, done, delete with Undo), through the quick actions.
 */
export function ReviewView({
  data,
  today,
  thisWeek,
  nextWeek,
  choices,
}: {
  data: ReviewData;
  today: LocalDate;
  thisWeek: LocalDate[];
  nextWeek: LocalDate[];
  /** The days a row can be planned for. */
  choices: Choice[];
}) {
  const router = useRouter();
  const step = data.step;
  const { back, next } = neighbours(step);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  // A new step moves focus to its heading, so a screen reader hears where it is; the first visit leaves focus be.
  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target as HTMLElement | null)) return;
      const to = e.key === "[" ? back : e.key === "]" ? next : null;
      if (!to) return;
      e.preventDefault();
      router.push(stepHref(to));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [back, next, router]);

  const at = REVIEW_STEPS.indexOf(step) + 1;

  return (
    <div className="mx-auto w-full max-w-[880px] min-w-0 px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
      <PageHeader heading={<h1 className="headline">Weekly review</h1>}>
        <p className="page-summary">
          The week of {formatWeekHeading(thisWeek)}, and the one after
        </p>
      </PageHeader>

      <nav aria-label="Review steps" className="mt-5 max-rail:mt-2">
        <ol className="flex flex-wrap gap-x-1 gap-y-1 text-[13px]">
          {REVIEW_STEPS.map((s, i) => (
            <li key={s}>
              <Link
                href={stepHref(s)}
                aria-current={s === step ? "step" : undefined}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-medium pointer-coarse:min-h-11 ${
                  s === step ? "bg-press text-ink" : "max-rail:min-w-9 max-rail:justify-center text-ink-2 hover:bg-hover hover:text-ink"
                }`}
              >
                <span className="tabular" aria-hidden="true">
                  {i + 1}
                </span>
                {/* A phone names only the step it is on, so the six fit one row. */}
                <span className={s === step ? "" : "max-rail:sr-only"}>{STEP_LABEL[s]}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <section aria-labelledby="review-step" className="mt-6">
        {/* The step list above already numbers and marks the step, so the count is said, not shown twice. */}
        <p className="sr-only">
          Step {at} of {REVIEW_STEPS.length}
        </p>
        <h2 id="review-step" ref={heading} tabIndex={-1} className="font-display text-xl leading-[1.25] font-medium outline-none">
          {STEP_LABEL[step]}
        </h2>
        <StepBody data={data} today={today} nextWeek={nextWeek} choices={choices} />
      </section>

      <nav aria-label="Review" className="mt-8 flex items-center gap-3 border-t border-rule-soft pt-4">
        {back && (
          <Link href={stepHref(back)} className="press rounded-full bg-press px-4 py-2 font-medium text-ink-2 hover:text-ink pointer-coarse:py-3">
            Back
          </Link>
        )}
        <span className="flex-1" />
        <span className="hidden text-xs text-ink-3 pointer-fine:inline">
          <kbd className="font-sans">[</kbd> and <kbd className="font-sans">]</kbd> step
        </span>
        {next ? (
          <Link href={stepHref(next)} className="press rounded-full bg-ink px-4 py-2 font-medium text-paper hover:opacity-90 pointer-coarse:py-3">
            Next: {STEP_LABEL[next]}
          </Link>
        ) : (
          <Link href="/week" className="press rounded-full bg-ink px-4 py-2 font-medium text-paper hover:opacity-90 pointer-coarse:py-3">
            Go to the Week
          </Link>
        )}
      </nav>
    </div>
  );
}

function StepBody({ data, today, nextWeek, choices }: { data: ReviewData; today: LocalDate; nextWeek: LocalDate[]; choices: Choice[] }) {
  switch (data.step) {
    case "done":
      return (
        <>
          <p className="mt-2 text-ink-2">{doneLine(data.count, data.full)}</p>
          {/* One card for the week: an area a row, its name beside what was done in it, as the coming week is laid out. */}
          {data.groups.length > 0 && (
            <div className="surface mt-4 overflow-hidden px-3 py-1.5 [&>div:last-child]:border-b-0">
              {data.groups.map((g) => (
                <div key={g.areaId ?? "none"} className={`${rowLine} grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-x-4 gap-y-1 max-[480px]:grid-cols-1`}>
                  <h3 className="flex min-w-0 items-center self-start text-[13px] font-medium text-ink-2">
                    {g.area ? <AreaLabel name={g.area} color={g.areaColor} /> : "No area"}
                    <span className="ml-2 text-ink-3 tabular">{g.rows.length}</span>
                  </h3>
                  <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
                    {g.rows.map((r) => (
                      <li key={r.id} className="break-words text-ink">
                        {r.title}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </>
      );
    case "leftover":
      return <Leftover rows={data.rows} today={today} nextWeek={nextWeek} choices={choices} />;
    case "inbox":
      return (
        <Rows
          rows={data.rows}
          intro={countLine(data.rows.length, "item has no day yet. Plan it, or leave it here.", "items have no day yet. Plan any of them, or leave them here.", "The Inbox is empty.")}
          today={today}
          nextWeek={nextWeek}
          choices={choices}
          extra={() => null}
        />
      );
    case "due":
      return <DueSoon rows={data.rows} today={today} nextWeek={nextWeek} choices={choices} />;
    case "next":
      return (
        <>
          <p className="mt-2 text-ink-2">{countLine(data.days.reduce((n, d) => n + d.count, 0), "thing is planned for the coming week.", "things are planned for the coming week.", "Nothing is planned for the coming week yet.")}</p>
          <ul className={`${card} mt-4`}>
            {data.days.map((d) => (
              <li key={d.date} className={`${rowLine} grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-x-4 max-[480px]:grid-cols-1`}>
                <div>
                  <p className="font-medium text-ink">{formatDayHeading(d.date)}</p>
                  <p className="text-xs text-ink-3 tabular">{loadLine(d)}</p>
                </div>
                {d.count > 0 && (
                  <p className="min-w-0 text-[13px] text-ink-2 break-words">
                    {d.titles.join(", ")}
                    {d.count > d.titles.length && <span className="text-ink-3">, and {d.count - d.titles.length} more</span>}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {data.full && <p className="mt-3 text-[13px] text-ink-3">Only the first planned items are counted. Some days may hold more.</p>}
        </>
      );
    case "finish":
      return <p className="mt-2 max-w-[52ch] text-ink-2">That is the week reviewed. The coming week is on the Week page whenever you want it.</p>;
  }
}

/** The row a control sits in. */
const rowEl = (el: HTMLElement) => el.closest<HTMLElement>("[data-quick]");

/** Where a row's title leads: the item open on its day, or in the Inbox. */
function openHref(row: ReviewRow, today: LocalDate): string {
  const path = row.day === null ? "/inbox" : row.day === today ? "/today" : `/day/${row.day}`;
  return `${path}?${SELECTED_ITEM_PARAM}=${encodeURIComponent(row.id)}`;
}

/** Plans a row for a day, with Undo that puts it back on its old day or in the Inbox. */
function planRow(quick: Quick, row: ReviewRow, on: LocalDate, today: LocalDate, el: HTMLElement | null, stays: boolean) {
  const qi = row.quick;
  if (!stays) focusNeighbour(el);
  quick.save(qi, stays ? {} : { hidden: true }, () => quick.actions.plan(row.id, on), `${row.title} is planned for ${dayWords(on, today)}.`, () =>
    quick.save(qi, {}, () => (row.day ? quick.actions.plan(row.id, row.day) : quick.actions.unplan(row.id)), `${row.title} is back where it was.`),
  );
}

function Rows({
  rows,
  intro,
  today,
  nextWeek,
  choices,
  extra,
  top,
  stays = false,
}: {
  rows: ReviewRow[];
  intro: string;
  today: LocalDate;
  nextWeek: LocalDate[];
  choices: Choice[];
  /** The step's own choices for a row, after Plan. */
  extra: (row: ReviewRow) => ReactNode;
  top?: ReactNode;
  /** A planned row stays listed (still due), its line updated, rather than leaving the step. */
  stays?: boolean;
}) {
  const quick = useQuick();
  const shown = rows.filter((r) => !quick?.patched(r.id)?.hidden);
  return (
    <>
      <p className="mt-2 text-ink-2">{rows.length > 0 && shown.length === 0 ? "All sorted." : intro}</p>
      {top}
      {shown.length > 0 && (
        <ul className={`${card} mt-4`}>
          {shown.map((row) => (
            <Row key={row.id} row={row} today={today} nextWeek={nextWeek} choices={choices} extra={extra} stays={stays} />
          ))}
        </ul>
      )}
    </>
  );
}

function Row({
  row,
  today,
  nextWeek,
  choices,
  extra,
  stays,
}: {
  row: ReviewRow;
  today: LocalDate;
  nextWeek: LocalDate[];
  choices: Choice[];
  extra: (row: ReviewRow) => ReactNode;
  stays: boolean;
}) {
  const quick = useQuick();
  const li = useRef<HTMLLIElement | null>(null);
  const selectId = useId();
  const [on, setOn] = useState<LocalDate>(nextWeek[0]);
  const href = openHref(row, today);
  const title = quick?.patched(row.id)?.title ?? row.title;
  const hooks: RowHooks = { onOpen: () => quick?.go(href), planBox: true };
  const props = rowProps(quick, { ...row.quick, title }, hooks);
  const ref = (el: HTMLLIElement | null) => {
    li.current = el;
    if ("ref" in props) props.ref?.(el);
  };
  return (
    <li {...props} ref={ref} className={`${rowLine} grid gap-y-2`}>
      <div className="min-w-0">
        <Link href={href} data-quick-focus className="rounded font-medium break-words text-ink tap-y hover:underline">
          {title}
        </Link>
        {(row.meta || row.area) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
            {row.meta && <span>{row.meta}</span>}
            {row.area && <AreaLabel name={row.area} color={row.areaColor} />}
          </p>
        )}
      </div>
      {quick && (
        <div className="flex flex-wrap items-center gap-2">
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              planRow(quick, row, on, today, li.current, stays);
            }}
          >
            <label htmlFor={selectId} className="sr-only">
              Day to plan {title} for
            </label>
            <select
              id={selectId}
              value={on}
              onChange={(e) => setOn(e.currentTarget.value as LocalDate)}
              className="h-8 rounded-[10px] border border-rule bg-sheet px-2 text-[13px] text-ink pointer-coarse:min-h-11"
            >
              {choices.map((c) => (
                <option key={c.on} value={c.on}>
                  {c.label}
                </option>
              ))}
            </select>
            <button type="submit" className={action} aria-label={`Plan ${title}`}>
              Plan
            </button>
          </form>
          {extra(row)}
        </div>
      )}
    </li>
  );
}

function Leftover({ rows, today, nextWeek, choices }: { rows: ReviewRow[]; today: LocalDate; nextWeek: LocalDate[]; choices: Choice[] }) {
  const quick = useQuick();
  const shown = rows.filter((r) => !quick?.patched(r.id)?.hidden);

  function allToInbox() {
    if (!quick) return;
    const moving = shown;
    quick.batch(
      moving.map((r) => [r.id, { hidden: true }]),
      async () => {
        const results = await Promise.all(moving.map((r) => reach(quick.actions.unplan(r.id))));
        const failed = results.find((r) => !r.ok);
        if (failed && !failed.ok) return { news: failed.error };
        return {
          news: moving.length === 1 ? `${moving[0].title} is in the Inbox.` : `${moving.length} items are in the Inbox.`,
          undo: () =>
            quick.batch([], async () => {
              const back = await Promise.all(moving.map((r) => reach(r.day ? quick.actions.plan(r.id, r.day) : Promise.resolve({ ok: true as const }))));
              const no = back.find((r) => !r.ok);
              return { news: no && !no.ok ? no.error : "They are back on their days." };
            }),
        };
      },
    );
  }

  return (
    <Rows
      rows={rows}
      intro={countLine(rows.length, "item planned for an earlier day is still open.", "items planned for earlier days are still open.", "Nothing is left over from earlier days.")}
      today={today}
      nextWeek={nextWeek}
      choices={choices}
      top={
        quick && shown.length > 1 ? (
          <button type="button" className={`${action} mt-3`} onClick={allToInbox}>
            Move all to Inbox
          </button>
        ) : null
      }
      extra={(row) =>
        quick && (
          <>
            <button
              type="button"
              className={action}
              aria-label={`Move to Inbox: ${row.title}`}
              onClick={(e) => {
                focusNeighbour(rowEl(e.currentTarget));
                quick.save(row.quick, { hidden: true }, () => quick.actions.unplan(row.id), `${row.title} is in the Inbox.`, () =>
                  row.day ? quick.save(row.quick, {}, () => quick.actions.plan(row.id, row.day!), `${row.title} is back on its day.`) : undefined,
                );
              }}
            >
              Move to Inbox
            </button>
            <button
              type="button"
              className={action}
              aria-label={`Mark ${row.title} done`}
              onClick={(e) => {
                focusNeighbour(rowEl(e.currentTarget));
                quick.save(row.quick, { hidden: true }, () => quick.actions.setDone(row.id, true), `${row.title} is done.`, () =>
                  quick.save(row.quick, {}, () => quick.actions.setDone(row.id, false), `${row.title} is open again.`),
                );
              }}
            >
              Done
            </button>
            <button type="button" className={action} aria-label={`Delete ${row.title}`} onClick={(e) => quick.remove(row.quick, "one", rowEl(e.currentTarget))}>
              Delete
            </button>
          </>
        )
      }
    />
  );
}

function DueSoon({ rows, today, nextWeek, choices }: { rows: ReviewRow[]; today: LocalDate; nextWeek: LocalDate[]; choices: Choice[] }) {
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(() => new Set());
  return (
    <Rows
      rows={rows}
      intro={countLine(rows.length, "open item is due in the next two weeks.", "open items are due in the next two weeks.", "Nothing open is due in the next two weeks.")}
      today={today}
      nextWeek={nextWeek}
      choices={choices}
      stays
      extra={(row) => (
        <button
          type="button"
          className={action}
          aria-pressed={confirmed.has(row.id)}
          aria-label={`Confirm ${row.title}`}
          onClick={() =>
            setConfirmed((now) => {
              const out = new Set(now);
              if (out.has(row.id)) out.delete(row.id);
              else out.add(row.id);
              return out;
            })
          }
        >
          Confirm
        </button>
      )}
    />
  );
}
