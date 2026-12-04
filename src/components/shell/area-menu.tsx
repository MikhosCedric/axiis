"use client";

import { useState } from "react";
import { Floating } from "@/components/floating";
import { setAreaColorAction } from "@/features/account/actions";
import { AreaColorForm } from "@/features/detail/new-area";
import type { Box } from "@/lib/placement";
import type { AreaColor } from "@/domain/area-color";

const row =
  "flex h-9 w-full items-center rounded-md px-2 text-left text-sm font-medium text-ink hover:bg-hover focus-visible:outline-offset-[-2px] active:bg-press pointer-coarse:h-11";

/**
 * An area's quick menu, opened from its row in the side panel or the phone's More sheet: the palette, which saves
 * on each pick, then Rename (in the row itself) and Show only this, which unticks the others on this device.
 */
export default function AreaMenu({
  id,
  name,
  color,
  at,
  only,
  onPicked,
  onRename,
  onOnly,
  onClosed,
}: {
  id: string;
  name: string;
  color: AreaColor | null;
  at: Box;
  /** It is the one area showing, so the menu offers all of them back. */
  only: boolean;
  /** The colour shows in the row at once, before the page has been asked again. */
  onPicked: (color: AreaColor | null) => void;
  onRename: () => void;
  onOnly: () => void;
  onClosed: (refocus: boolean) => void;
}) {
  const [message, setMessage] = useState("");
  return (
    <Floating at={at} label={`Options for ${name}`} onClosed={onClosed} pinned className="max-h-[calc(100dvh-32px)] w-[min(296px,calc(100vw-32px))] overflow-y-auto rounded-xl! p-3">
      <AreaColorForm
        name={name}
        color={color}
        save={async (next) => {
          onPicked(next);
          const result = await setAreaColorAction(id, next);
          if (!result.ok) onPicked(color);
          return result;
        }}
        onMessage={setMessage}
        onDone={() => onClosed(true)}
      />
      <p role="status" className="min-h-5 text-[13px] text-ink-2">
        {message}
      </p>
      <div className="mt-1 border-t border-rule-soft pt-1">
        <button type="button" className={row} onClick={onRename}>
          Rename
        </button>
        <button type="button" className={row} onClick={onOnly}>
          {only ? "Show all areas" : "Show only this"}
        </button>
      </div>
    </Floating>
  );
}
