"use client";

import Link from "next/link";
import { AreaMark } from "@/components/area-mark";
import { useKeepFilter } from "@/features/filter/keep-filter";
import { COUNTDOWNS_PATH, type CountdownStrip } from "./model";

/**
 * The nearest countdowns, in the Day's side column: one line each, the title and how long is left, with the
 * area's dot. Quiet like its neighbours: nothing about being late, and it is not drawn when nothing is ahead.
 */
export function CountdownsStrip({ data, onSelect }: { data: CountdownStrip; onSelect: (id: string) => void }) {
  const keep = useKeepFilter();
  // The dot column is kept only while some row has a coloured area, so titles start under the heading otherwise.
  const dots = data.rows.some((row) => row.areaColor !== null);
  return (
    <section aria-labelledby="countdowns-h" className="surface side-part mb-3 px-4 py-3" data-countdowns-strip>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="countdowns-h" className="text-[13px] font-semibold text-ink-2">
          Countdowns
        </h2>
        <Link
          href={keep(COUNTDOWNS_PATH)}
          className="tap-y text-xs font-medium text-ink-2 underline decoration-rule underline-offset-2 hover:text-ink hover:decoration-ink"
        >
          {data.total > data.rows.length ? `All ${data.total}` : "All"}
          <span className="sr-only"> countdowns</span>
        </Link>
      </div>
      <ul className="mt-0.5">
        {data.rows.map((row) => (
          <li key={row.id} className="flex items-center gap-2.5">
            {dots && (
              <span aria-hidden="true" className="grid w-2 flex-none place-items-center">
                <AreaMark color={row.areaColor} />
              </span>
            )}
            <button
              type="button"
              onClick={() => onSelect(row.id)}
              className="tap-y min-w-0 flex-1 cursor-pointer truncate rounded text-left font-medium hover:underline"
            >
              {row.title}
              <span className="sr-only">
                , {row.words}, {row.date}
              </span>
            </button>
            <span aria-hidden="true" className="flex-none text-xs text-ink-3 tabular">
              {row.words}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
