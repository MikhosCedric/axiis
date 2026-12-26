"use client";

import { useState } from "react";
import { HIDEABLE_PLACES, place, type PlaceId } from "@/components/shell/places";
import { saveHiddenPlaces } from "@/components/shell/prefs";

/** The pages a menu can do without, each with a tick. The menus are drawn from the cookie, so the caller reads the page again once it is saved. */
export function PlacesChoice({ hidden: saved, onSaved }: { hidden: readonly PlaceId[]; onSaved: (message: string) => void }) {
  const [hidden, setHidden] = useState(saved);

  function toggle(id: PlaceId) {
    const next = hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id];
    setHidden(next);
    saveHiddenPlaces(next);
    onSaved(`${place(id).label} is ${next.includes(id) ? "hidden" : "shown"} on this device.`);
  }

  return (
    <ul aria-label="Pages in the menu" className="surface mt-3 max-w-[420px] overflow-hidden px-3.5 max-rail:max-w-none">
      {HIDEABLE_PLACES.map(place).map((p) => {
        const on = !hidden.includes(p.id);
        return (
          // The side panel never lists the ones with no group, so on a wide screen there is nothing to choose.
          <li key={p.id} className={`border-rule-soft not-first:border-t ${p.group === null ? "rail:hidden" : ""}`}>
            <label className="flex min-h-13 cursor-pointer items-center gap-3 py-2 active:opacity-60">
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-medium text-ink">{p.label}</span>
                <span className="text-[13px] text-ink-2">{p.hint}</span>
              </span>
              <input type="checkbox" checked={on} onChange={() => toggle(p.id)} className="peer sr-only" />
              <span
                aria-hidden="true"
                className={`inline-flex size-5 flex-none items-center justify-center rounded-[5px] border-[1.5px] text-paper peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${on ? "border-ink bg-ink" : "border-field"}`}
              >
                {on && (
                  <svg viewBox="0 0 12 12" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2.5 6.2l2.4 2.4 4.6-5" />
                  </svg>
                )}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
