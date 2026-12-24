"use client";

import { useId, useSyncExternalStore } from "react";
import { ACCENTS, type Accent } from "@/components/shell/appearance";

const ACCENT_LABEL: Record<Accent, { name: string }> = {
  verdigris: { name: "Verdigris" },
  cobalt: { name: "Cobalt" },
  violet: { name: "Violet" },
  magenta: { name: "Magenta" },
};

function subscribeAppearance(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-accent", "data-paper"] });
  return () => observer.disconnect();
}

/** The accent or paper on this page now, kept current when a choice or Reset changes it. */
export function useAppearance<T>(read: (value: string | undefined) => T, attr: "accent" | "paper", initial: T): T {
  return useSyncExternalStore(
    subscribeAppearance,
    () => read(document.documentElement.getAttribute(`data-${attr}`) ?? undefined),
    () => initial,
  );
}

/**
 * The accents as a native radio group, like the area colour picker: arrow keys move and choose, Tab leaves. Each
 * swatch is drawn from its own token; the chosen one is ringed in Ink (selection is ink), focus keeps the global ring.
 */
export function AccentPicker({ value, onChoose }: { value: Accent; onChoose: (next: Accent) => void }) {
  const group = useId();
  return (
    <fieldset className="mt-2 flex flex-wrap items-center gap-1">
      <legend className="sr-only">Accent</legend>
      {ACCENTS.map((accent) => (
        <label
          key={accent}
          title={ACCENT_LABEL[accent].name}
          className="relative grid size-9 cursor-pointer place-items-center rounded-full hover:bg-hover has-checked:shadow-[inset_0_0_0_1.5px_var(--ink)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent pointer-coarse:size-11"
        >
          <input
            type="radio"
            name={group}
            value={accent}
            checked={value === accent}
            onChange={() => onChoose(accent)}
            className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
          />
          <span className="sr-only">{ACCENT_LABEL[accent].name}</span>
          <span aria-hidden="true" className="size-5 rounded-full" style={{ background: `var(--accent-${accent})` }} />
        </label>
      ))}
      <span aria-hidden="true" className="ml-2 text-[13px] text-ink-2">
        {ACCENT_LABEL[value].name}
      </span>
    </fieldset>
  );
}
