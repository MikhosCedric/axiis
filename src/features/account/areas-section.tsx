"use client";

import Link from "next/link";
import { startTransition, useEffect, useId, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { AreaLabel } from "@/components/area-mark";
import { ColorPicker, SwatchButton } from "@/components/color-picker";
import { COLOR_HINT_COOKIE } from "@/components/shell/cookies";
import { wantsColorNudge, type AreaColor } from "@/domain/area-color";
import type { Area, AreaId } from "@/domain/item";
import { ConfirmDelete } from "@/features/detail/confirm-delete";
import type { ActionResult } from "@/features/today/commands";
import { AREA_LIMIT, AREA_NAME_MAX, moved, type MoveDirection } from "./commands";
import { ArrowIcon } from "./icons";
import { useLatestSave } from "@/lib/latest-save";
import { reach } from "@/lib/reach";

export type AreaActions = {
  add(name: string): Promise<ActionResult>;
  rename(id: string, name: string): Promise<ActionResult>;
  remove(id: string): Promise<ActionResult>;
  /** Undo for a removal: areas are soft-deleted, so one can come back with its items. */
  restore(id: string): Promise<ActionResult>;
  move(id: string, direction: MoveDirection): Promise<ActionResult>;
  color(id: string, color: AreaColor | null): Promise<ActionResult>;
  /** Puts an area away on every device, and brings it back. Without them, nothing here offers archiving. */
  archive?(id: string): Promise<ActionResult>;
  unarchive?(id: string): Promise<ActionResult>;
};

/** Where the items of archived areas are listed. */
export const ARCHIVED_PATH = "/settings/archived";

type Change =
  | { kind: "move"; id: AreaId; direction: MoveDirection }
  | { kind: "rename"; id: AreaId; name: string }
  | { kind: "color"; id: AreaId; color: AreaColor | null }
  | { kind: "remove"; id: AreaId }
  | { kind: "archive"; id: AreaId };

function apply(areas: Area[], change: Change): Area[] {
  switch (change.kind) {
    case "move": {
      const ids = moved(
        areas.map((a) => a.id),
        change.id,
        change.direction,
      );
      return ids ? ids.map((id) => areas.find((a) => a.id === id)!) : areas;
    }
    case "rename":
      return areas.map((a) => (a.id === change.id ? { ...a, name: change.name } : a));
    case "color":
      return areas.map((a) => (a.id === change.id ? { ...a, color: change.color } : a));
    case "remove":
    case "archive":
      return areas.filter((a) => a.id !== change.id);
  }
}

const iconButton =
  "grid size-8 pointer-coarse:size-11 place-items-center rounded-md text-ink-3 hover:bg-hover active:bg-press hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-35 aria-disabled:hover:bg-transparent aria-disabled:hover:text-ink-3";

export function AreasSection({
  areas,
  archived = null,
  actions,
  colorHint = false,
}: {
  areas: Area[];
  /** Archived areas; null while the database has no archive, and archiving is then not offered. */
  archived?: Area[] | null;
  actions: AreaActions;
  colorHint?: boolean;
}) {
  const [shown, change] = useOptimistic(areas, apply);
  const [shelf, unshelve] = useOptimistic(archived ?? [], (rows: Area[], id: AreaId) => rows.filter((a) => a.id !== id));
  const canArchive = archived !== null && actions.archive !== undefined && actions.unarchive !== undefined;
  // The area just archived, said with Undo until the next change here.
  const [shelved, setShelved] = useState<{ id: AreaId; name: string } | null>(null);
  const [hint, setHint] = useState(colorHint);
  const [error, setError] = useState<string | null>(null);
  // The area just removed, offered back until the next change here.
  const [removed, setRemoved] = useState<{ id: AreaId; name: string } | null>(null);
  const prefix = useId();
  const refocus = useRef<{ id: AreaId; direction: MoveDirection } | null>(null);
  const [picking, setPicking] = useState<AreaId | null>(null);
  // On a phone a row is its name and colour; its other buttons come out under it when asked for, one row at a time.
  const [managing, setManaging] = useState<AreaId | null>(null);
  // Arrow keys through the palette choose a colour per press; only the last of a run needs to reach the server.
  const saveColor = useLatestSave((id: string, color: AreaColor | null) => actions.color(id, color));
  const moveButtonId = (id: AreaId, direction: MoveDirection) => `${prefix}-${direction}-${id}`;

  // Moving a row can take the pressed button out of the document and drop focus to the body; put it back.
  useEffect(() => {
    const target = refocus.current;
    if (target && (document.activeElement === null || document.activeElement === document.body)) {
      document.getElementById(moveButtonId(target.id, target.direction))?.focus();
    }
  });

  function run(optimistic: Change | null, work: () => Promise<ActionResult>, done?: () => void) {
    setError(null);
    setRemoved(null);
    setShelved(null);
    startTransition(async () => {
      if (optimistic) change(optimistic);
      const result = await reach(work());
      if (!result.ok) setError(result.error);
      else done?.();
    });
  }

  function undoRemove(area: { id: AreaId; name: string }) {
    run(null, () => actions.restore(area.id));
  }

  function bringBack(id: AreaId) {
    setError(null);
    setRemoved(null);
    setShelved(null);
    startTransition(async () => {
      unshelve(id);
      const result = await reach(actions.unarchive!(id));
      if (!result.ok) setError(result.error);
    });
  }

  function move(id: AreaId, direction: MoveDirection, index: number) {
    const atEnd = direction === "up" ? index === 0 : index === shown.length - 1;
    if (atEnd) return;
    refocus.current = { id, direction };
    run({ kind: "move", id, direction }, () => actions.move(id, direction));
  }

  return (
    <section aria-labelledby={`${prefix}-heading`} onPointerDown={() => (refocus.current = null)}>
      <h2 id={`${prefix}-heading`} className="font-display text-xl font-medium">
        Areas
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        Each area tints its blocks. Removing one keeps its items under No area.
        {canArchive &&
          " Archiving puts one away with its items; Search still finds them."}
      </p>
      {hint && wantsColorNudge(shown) && (
        <p data-color-hint className="mt-3 flex max-w-[60ch] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-rule-soft bg-sheet px-3 py-2 text-[13px] text-ink-2 [--ground:var(--sheet)]">
          <span className="min-w-0 flex-1">Give your areas a colour to tell them apart at a glance. The swatch on each row picks one.</span>
          <button
            type="button"
            onClick={() => {
              setHint(false);
              document.cookie = `${COLOR_HINT_COOKIE}=off; path=/; max-age=31536000; samesite=lax`;
            }}
            className="-mr-1 rounded-md px-2 py-1 font-medium text-ink-2 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:min-h-11"
          >
            Not now
          </button>
        </p>
      )}

      {shown.length > 0 ? (
        <ul className="surface mt-4 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
          {shown.map((area, index) => (
            <li
              key={area.id}
              className="group/area grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 border-b border-rule-soft py-1 rail:grid-cols-[minmax(0,1fr)_auto_auto]"
            >
              <AreaName
                area={area}
                onSave={(name) => run({ kind: "rename", id: area.id, name }, () => actions.rename(area.id, name))}
                onError={setError}
              />
              <span className="flex items-center rail:col-start-3 rail:row-start-1">
                <SwatchButton
                  name={area.name}
                  color={area.color}
                  open={picking === area.id}
                  controls={`${prefix}-colors-${area.id}`}
                  onToggle={() => setPicking((open) => (open === area.id ? null : area.id))}
                />
                <button
                  type="button"
                  aria-label={`More for ${area.name}`}
                  aria-expanded={managing === area.id}
                  aria-controls={`${prefix}-manage-${area.id}`}
                  onClick={() => setManaging((open) => (open === area.id ? null : area.id))}
                  className={`${iconButton} rail:hidden`}
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16" width={16} height={16} fill="currentColor">
                    <circle cx="3" cy="8" r="1.4" />
                    <circle cx="8" cy="8" r="1.4" />
                    <circle cx="13" cy="8" r="1.4" />
                  </svg>
                </button>
              </span>
              <span
                id={`${prefix}-manage-${area.id}`}
                className={`group/actions flex items-center rail:col-start-2 rail:row-start-1 transition-opacity duration-(--dur-quick) rail:pointer-fine:opacity-0 rail:pointer-fine:group-hover/area:opacity-100 rail:pointer-fine:group-focus-within/area:opacity-100 max-rail:order-last max-rail:col-span-full max-rail:justify-end ${managing === area.id ? "motion-safe:max-rail:animate-pop-in" : "max-rail:hidden"}`}
              >
                {(["up", "down"] as const).map((direction) => {
                  const atEnd = direction === "up" ? index === 0 : index === shown.length - 1;
                  return (
                    <button
                      key={direction}
                      id={moveButtonId(area.id, direction)}
                      type="button"
                      aria-label={`Move ${area.name} ${direction}`}
                      title={`Move ${direction}`}
                      aria-disabled={atEnd || undefined}
                      onClick={() => move(area.id, direction, index)}
                      className={`${iconButton} group-has-[[role=group]]/actions:hidden`}
                    >
                      <ArrowIcon direction={direction} />
                    </button>
                  );
                })}
                {canArchive && (
                  <button
                    type="button"
                    aria-label={`Archive ${area.name}`}
                    title="Archive"
                    onClick={() =>
                      run({ kind: "archive", id: area.id }, () => actions.archive!(area.id), () => setShelved({ id: area.id, name: area.name }))
                    }
                    className={`${iconButton} group-has-[[role=group]]/actions:hidden`}
                  >
                    <ArchiveIcon />
                  </button>
                )}
                <ConfirmDelete
                  compact
                  label={`Remove ${area.name}`}
                  prompt={`Remove ${area.name}? Its items stay, under No area.`}
                  onConfirm={() =>
                    run({ kind: "remove", id: area.id }, () => actions.remove(area.id), () => setRemoved({ id: area.id, name: area.name }))
                  }
                />
              </span>
              {picking === area.id && (
                <ColorPicker
                  id={`${prefix}-colors-${area.id}`}
                  name={area.name}
                  color={area.color}
                  onPick={(color) => run({ kind: "color", id: area.id, color }, () => saveColor(area.id, color))}
                />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-ink-3">No areas yet. Everything sits under No area until you add one.</p>
      )}

      <p role="status" className="mt-1.5 flex min-h-5 flex-wrap items-center gap-x-2 text-[13px] text-ink-2">
        {error ??
          (shelved && (
            <>
              <span>Archived {shelved.name}. Its items have left your views.</span>
              <button
                type="button"
                onClick={() => bringBack(shelved.id)}
                className="-my-1 rounded-md px-2 py-1 font-medium text-ink underline decoration-rule underline-offset-3 hover:bg-hover active:bg-press pointer-coarse:min-h-11"
              >
                Undo
              </button>
            </>
          )) ??
          (removed && (
            <>
              <span>Removed {removed.name}. Its items show under No area.</span>
              <button
                type="button"
                onClick={() => undoRemove(removed)}
                className="-my-1 rounded-md px-2 py-1 font-medium text-ink underline decoration-rule underline-offset-3 hover:bg-hover active:bg-press pointer-coarse:min-h-11"
              >
                Undo
              </button>
            </>
          ))}
      </p>

      {shown.length < AREA_LIMIT ? (
        <AddArea onAdd={actions.add} onError={setError} />
      ) : (
        <p className="text-ink-2">You have {AREA_LIMIT} areas, the most Axiis keeps. Remove or archive one to add another.</p>
      )}

      {canArchive && shelf.length > 0 && (
        <div className="mt-6">
          <h3 id={`${prefix}-archived`} className="font-display text-base font-medium">
            Archived
          </h3>
          <p className="mt-1 max-w-[60ch] text-[13px] text-ink-2">
            Put away, not deleted. Unarchive brings an area back with all its items.{" "}
            <Link href={ARCHIVED_PATH} className="font-medium text-ink underline decoration-rule underline-offset-3 hover:decoration-ink">
              See what they hold
            </Link>
          </p>
          <ul aria-labelledby={`${prefix}-archived`} className="surface mt-2 overflow-hidden px-3 py-1 [&_li:last-child]:border-b-0">
            {shelf.map((area) => (
              <li key={area.id} className="flex items-center gap-3 border-b border-rule-soft py-1.5">
                <AreaLabel name={area.name} color={area.color} className="flex-1 px-2 text-[15px] text-ink-2" />
                <button
                  type="button"
                  aria-label={`Unarchive ${area.name}`}
                  onClick={() => bringBack(area.id)}
                  className="flex-none rounded-full bg-hover px-2.5 py-1 text-[13px] font-medium text-ink hover:bg-press active:bg-press pointer-coarse:min-h-11"
                >
                  Unarchive
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * The area's name, editable in place. Enter or leaving the field saves; Escape puts the saved name back.
 * `draft` is null whenever there is nothing unsaved, so a blur after Enter does not save twice.
 */
function AreaName({
  area,
  onSave,
  onError,
}: {
  area: Area;
  onSave: (name: string) => void;
  onError: (message: string | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit(text: string) {
    const name = text.trim();
    setDraft(null);
    if (name === area.name) return;
    if (!name) {
      onError("An area needs a name, so the old one is back.");
      return;
    }
    onSave(name);
  }

  return (
    <input
      value={draft ?? area.name}
      aria-label={`Rename ${area.name}`}
      title={area.name}
      maxLength={AREA_NAME_MAX}
      spellCheck={draft !== null}
      autoComplete="off"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== null && commit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit(e.currentTarget.value);
        } else if (e.key === "Escape") {
          setDraft(null);
          onError(null);
        }
      }}
      className="w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 py-1.5 text-[15px] text-ink hover:border-rule-soft focus:border-field focus:bg-sheet"
    />
  );
}

function AddArea({ onAdd, onError }: { onAdd: AreaActions["add"]; onError: (message: string | null) => void }) {
  const [value, setValue] = useState("");
  const [pending, startAdding] = useTransition();
  const fieldId = useId();

  function submit(e: FormEvent) {
    e.preventDefault();
    const name = value.trim();
    if (!name) return;
    onError(null);
    startAdding(async () => {
      const result = await reach(onAdd(name));
      if (result.ok) setValue("");
      else onError(result.error);
    });
  }

  return (
    <form onSubmit={submit} autoComplete="off" className="flex max-w-[440px] gap-2">
      <label htmlFor={fieldId} className="sr-only">
        New area name
      </label>
      <input
        id={fieldId}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={AREA_NAME_MAX}
        placeholder="New area, like Studio or Family"
        className="min-w-0 flex-1 rounded-[10px] border border-field bg-sheet px-3 py-2 text-ink"
      />
      <button
        type="submit"
        aria-disabled={pending || undefined}
        className="rounded-full bg-hover px-3.5 py-2 font-medium text-ink hover:bg-press active:bg-press aria-disabled:opacity-60 pointer-coarse:min-h-11"
      >
        {pending ? "Adding" : "Add area"}
      </button>
    </form>
  );
}

/** A box with its lid, as the row menus draw Archive. */
function ArchiveIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 18 18" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.75" y="3.25" width="12.5" height="3.5" rx="1" />
      <path d="M3.75 6.75v7a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-7M7.25 9.75h3.5" />
    </svg>
  );
}
