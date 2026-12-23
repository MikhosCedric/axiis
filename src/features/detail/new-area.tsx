"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { ColorPicker } from "@/components/color-picker";
import { AREA_NAME_MAX } from "@/features/account/commands";
import { areaColorLabel, type AreaColor } from "@/domain/area-color";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";

const primary =
  "h-8 rounded-full bg-ink px-3.5 text-[13px] font-medium text-paper hover:opacity-90 disabled:cursor-default disabled:bg-hover disabled:text-ink-3 pointer-coarse:h-11";
const quiet = "h-8 rounded-full px-3 text-[13px] font-medium text-ink-2 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:h-11";

/**
 * "New area…" in the Area menu: a name and a colour in the menu's own layer, so an item can be filed in a new
 * area without going to Settings. The colour starts on `suggested` (the next one no area wears). Enter adds it,
 * and `onAdded` files the item in it; Escape closes the layer, leaving everything as it was.
 */
export function NewAreaForm({
  suggested,
  add,
  onAdded,
  onCancel,
}: {
  suggested: AreaColor;
  add: (name: string, color: AreaColor | null) => Promise<{ ok: true; id: string } | { ok: false; error: string }>;
  onAdded: (id: string, name: string, color: AreaColor | null) => void;
  onCancel: () => void;
}) {
  const nameId = useId();
  const colorId = useId();
  const errorId = useId();
  const [name, setName] = useState("");
  const [color, setColor] = useState<AreaColor | null>(suggested);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = name.trim();
    if (!text || pending) return;
    start(async () => {
      const result = await reach(add(text, color));
      if (result.ok) onAdded(result.id, text, color);
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-2">
      <label htmlFor={nameId} className="text-[13px] font-medium text-ink">
        New area
      </label>
      <input
        id={nameId}
        autoFocus
        value={name}
        maxLength={AREA_NAME_MAX}
        placeholder="Name"
        autoComplete="off"
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
        className="h-9 w-full rounded-lg border border-field bg-sheet px-3 text-sm text-ink pointer-coarse:h-11"
      />
      <ColorPicker id={colorId} name={name.trim() || "the new area"} color={color} onPick={setColor} />
      {error && (
        <p id={errorId} role="alert" className="text-[13px] text-ink">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-1.5">
        <button type="button" onClick={onCancel} className={quiet}>
          Cancel
        </button>
        <button type="submit" disabled={!name.trim() || pending} className={primary}>
          Add area
        </button>
      </div>
    </form>
  );
}

/**
 * "Change colour" in the Area menu: the palette for the item's area, in the menu's own layer. A pick saves at once,
 * as the picker in Settings does, so the arrow keys can try each colour; Done closes it.
 */
export function AreaColorForm({
  name,
  color,
  onPick,
  save,
  onMessage,
  onDone,
}: {
  name: string;
  color: AreaColor | null;
  /** The colour to draw now: the pick at once, and the one before it again if the save fails. Called outside the save's transition, which would hold it back until the save is over. */
  onPick?: (color: AreaColor | null) => void;
  save: (color: AreaColor | null) => Promise<ActionResult>;
  onMessage: (message: string) => void;
  onDone: () => void;
}) {
  const id = useId();
  const [shown, setShown] = useState(color);
  const [, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  // The chosen swatch takes focus as the palette replaces the menu, so the arrow keys work at once.
  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, []);

  function pick(next: AreaColor | null) {
    const before = shown;
    setShown(next);
    onPick?.(next);
    start(async () => {
      const result = await reach(save(next));
      if (result.ok) onMessage(next === null ? `${name} has no colour now.` : `${name} is ${areaColorLabel(next)} now.`);
      else {
        setShown(before);
        onPick?.(before);
        onMessage(result.error);
      }
    });
  }

  return (
    <div ref={box} className="grid gap-2">
      <p className="text-[13px] font-medium text-ink">Colour for {name}</p>
      <ColorPicker id={id} name={name} color={shown} onPick={pick} />
      <div className="flex justify-end">
        <button type="button" onClick={onDone} className={primary}>
          Done
        </button>
      </div>
    </div>
  );
}
