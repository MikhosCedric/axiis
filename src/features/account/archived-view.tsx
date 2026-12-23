"use client";

import { partHref } from "./settings-part";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { AreaLabel } from "@/components/area-mark";
import { BackLink } from "@/components/back-link";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";
import type { ArchivedArea, ArchivedData } from "./archived";

/**
 * The archived areas and what each holds. Their items are in no view, so this page and Search are
 * where they are found. Unarchive brings an area back with all of them.
 */
export function ArchivedView({ data, unarchive }: { data: ArchivedData; unarchive: (id: string) => Promise<ActionResult> }) {
  const [status, setStatus] = useState<string | null>(null);
  const [shown, drop] = useOptimistic(data.areas ?? [], (areas: ArchivedArea[], id: string) => areas.filter((a) => a.id !== id));

  function bringBack(area: ArchivedArea) {
    setStatus(null);
    startTransition(async () => {
      drop(area.id);
      const result = await reach(unarchive(area.id));
      setStatus(result.ok ? `${area.name} is back, with its items.` : result.error);
    });
  }

  return (
    <div className="mx-auto w-full max-w-[720px] px-4 pt-0.5 pb-16 rail:px-9 rail:pt-8">
      <BackLink fallback={partHref("areas")} label="Settings" />
      <h1 className="mt-2 headline">Archived</h1>
      <p className="page-summary max-w-[60ch]">
        Areas put away on every device. Their items are not in your views, but Search still finds them. Checklists you archive are at the foot of{" "}
        <Link href="/lists" className="text-ink underline decoration-rule underline-offset-3 hover:decoration-ink">
          Lists
        </Link>
        .
      </p>

      <p role="status" className="mt-3 min-h-5 text-[13px] text-ink-2">
        {status}
      </p>

      {data.areas === null ? (
        <p className="mt-2 max-w-[60ch] text-ink-2">Archiving is not ready yet. Nothing has been put away.</p>
      ) : shown.length === 0 ? (
        <p className="mt-2 max-w-[60ch] text-ink-2">
          Nothing is archived. To put an area away, use Archive beside it in{" "}
          <Link href={partHref("areas")} className="text-ink underline decoration-rule underline-offset-3 hover:decoration-ink">
            Settings
          </Link>
          .
        </p>
      ) : (
        <div className="mt-2 space-y-8">
          {shown.map((area) => (
            <section key={area.id} aria-labelledby={`archived-${area.id}`}>
              <div className="flex items-center gap-3">
                <h2 id={`archived-${area.id}`} className="min-w-0 flex-1 font-display text-lg font-medium">
                  <AreaLabel name={area.name} color={area.color} />
                </h2>
                <button
                  type="button"
                  aria-label={`Unarchive ${area.name}`}
                  onClick={() => bringBack(area)}
                  className="flex-none rounded-full bg-hover px-2.5 py-1 text-[13px] font-medium text-ink hover:bg-press active:bg-press pointer-coarse:min-h-11"
                >
                  Unarchive
                </button>
              </div>
              {area.items.length > 0 ? (
                <ul className="surface mt-2 overflow-hidden px-3 py-1 [&_li:last-child]:border-b-0">
                  {area.items.map((item) => (
                    <li key={item.id} className="border-b border-rule-soft">
                      <Link href={item.href} className="block rounded-md px-2 py-2 hover:bg-hover active:bg-press">
                        <span className={`block break-words ${item.done ? "text-ink-3" : "text-ink"}`}>{item.title}</span>
                        <span className="mt-0.5 block text-xs text-ink-3">
                          {item.kind}
                          {item.done ? ", done" : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-ink-2">Nothing in it.</p>
              )}
            </section>
          ))}
          {data.full && <p className="text-[13px] text-ink-3">Showing the first 200 items. Search finds the rest.</p>}
        </div>
      )}
    </div>
  );
}
