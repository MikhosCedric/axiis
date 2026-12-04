"use client";

import { useRef, useState, useTransition } from "react";
import { AREA_NAME_MAX } from "@/features/account/commands";
import { renameAreaAction } from "@/features/account/actions";
import { reach } from "@/lib/reach";

/** An area's name as a field in its row: Enter or leaving it saves, Escape keeps the old name. */
export default function AreaRename({ id, name, onDone }: { id: string; name: string; onDone: (refocus: boolean) => void }) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const settled = useRef(false);

  function save(refocus: boolean) {
    if (settled.current) return;
    const next = value.trim();
    if (!next || next === name) {
      settled.current = true;
      return onDone(refocus);
    }
    start(async () => {
      const result = await reach(renameAreaAction(id, next));
      if (!result.ok) return setError(result.error);
      settled.current = true;
      onDone(refocus);
    });
  }

  return (
    <div className="grid min-w-0 flex-1 gap-1 px-2 py-0.5">
      <input
        autoFocus
        aria-label={`New name for ${name}`}
        aria-invalid={error ? true : undefined}
        value={value}
        maxLength={AREA_NAME_MAX}
        autoComplete="off"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        onBlur={() => save(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save(true);
          } else if (e.key === "Escape") {
            // The phone's sheet behind the field stays open.
            e.preventDefault();
            e.stopPropagation();
            settled.current = true;
            onDone(true);
          }
        }}
        className="h-8 w-full min-w-0 rounded-md border border-field bg-sheet px-2 text-[13px] text-ink pointer-coarse:h-11"
      />
      {error && (
        <p role="alert" className="text-[13px] text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
