"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useId, useOptimistic, useRef, useState } from "react";
import type { AreaId } from "@/domain/item";
import { ConfirmDelete } from "@/features/detail/confirm-delete";
import { BackIcon } from "@/features/detail/icons";
import { createAutosave, hasUnsaved, SAVE_FAILED, statusLabel, type AutosaveState } from "./autosave";
import { leavingHref, OWN_FLUSH } from "./leave";
import { Connected } from "./connected";
import { LinkedFrom } from "./linked-from";
import { NOTE_TITLE_MAX } from "./doc";
import type { NotesActions, NoteView } from "./model";
import type { RefActions } from "./ref-menu";
import { RichText } from "./rich-text";
import { reach } from "@/lib/reach";
import { useFitHeight } from "@/lib/use-fit-height";

const EMPTY_DOC = { type: "doc", content: [{ type: "paragraph" }] };

type Content = { title: string; body: unknown };

function SaveStatus({ state, onRetry }: { state: AutosaveState; onRetry: () => void }) {
  return (
    <p role="status" className="min-h-5 text-[13px] text-ink-2">
      {state.kind === "failed" && state.error === SAVE_FAILED ? (
        <>
          That did not save.{" "}
          <button type="button" onClick={onRetry} className="rounded font-medium text-ink underline decoration-accent underline-offset-3">
            Try again.
          </button>
        </>
      ) : (
        statusLabel(state)
      )}
    </p>
  );
}

/** The note screen. Title and body autosave together; area, links and delete save on their own. */
export function NoteEditor({ view, actions, basePath = "/notes" }: { view: NoteView; actions: NotesActions; basePath?: string }) {
  const { note } = view;
  const router = useRouter();
  const [saveState, setSaveState] = useState<AutosaveState>({ kind: "idle" });
  // `changed` says whether anything was saved here, so leaving knows if the pages fetched ahead are out of date.
  const [{ autosave, changed }] = useState(() => {
    let saved = false;
    const save = async (content: Content) => {
      const result = await actions.save(note.id, content);
      if (result.ok) saved = true;
      return result;
    };
    return { autosave: createAutosave<Content>({ save, onState: setSaveState }), changed: () => saved };
  });
  // The first one, kept: a new page's actions must not run the effect below again, whose end is the note being left.
  const [left] = useState(() => actions.left);
  const content = useRef<Content>({ title: note.title, body: note.body ?? EMPTY_DOC });
  const deleted = useRef(false);
  const [title, setTitle] = useState(note.title);
  const [areaId, setAreaId] = useOptimistic(note.areaId);
  const [status, setStatus] = useState<string | null>(null);
  const titleId = useId();
  const areaFieldId = useId();
  const titleField = useRef<HTMLTextAreaElement>(null);
  const [refs] = useState<RefActions>(() => ({ noteId: note.id, search: actions.search, create: actions.create, link: actions.link }));
  useFitHeight(titleField, title);

  useEffect(() => {
    if (!note.title && note.body === null) titleField.current?.focus();
  }, [note.title, note.body]);

  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) {
      if (!hasUnsaved(autosave.state())) return;
      void autosave.flush();
      e.preventDefault();
    }
    // A link elsewhere in the app (the side panel, the nav bar, a linked item) waits for the last words, so the
    // page it opens is drawn from them. If they fail to save, the note stays open with its error and nothing is lost.
    function onClick(e: MouseEvent) {
      if (deleted.current || !hasUnsaved(autosave.state())) return;
      const to = leavingHref(e, window.location.href);
      if (to === null) return;
      e.preventDefault();
      void autosave.flush().then(() => {
        if (autosave.state().kind !== "failed") router.push(to);
      });
    }
    // A phone rarely sends beforeunload when the tab is put away or closed, so hiding the page saves too.
    function onHide() {
      if (document.visibilityState === "hidden" && hasUnsaved(autosave.state())) void autosave.flush();
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onHide);
      autosave.dispose();
      // Leaving inside the app unmounts the editor; whatever is pending still goes out.
      const settled = deleted.current ? Promise.resolve() : autosave.flush();
      void settled.then(() => {
        if ((changed() || deleted.current) && left) void left().catch(() => {});
      });
    };
  }, [autosave, changed, router, left]);

  function edit(next: Partial<Content>) {
    content.current = { ...content.current, ...next };
    autosave.edit(content.current);
  }

  function changeArea(value: string) {
    const next = value === "" ? null : (value as AreaId);
    setStatus(null);
    startTransition(async () => {
      setAreaId(next);
      const result = await reach(actions.setArea(note.id, next));
      if (!result.ok) setStatus(result.error);
    });
  }

  function remove() {
    deleted.current = true;
    autosave.dispose();
    setStatus(null);
    startTransition(async () => {
      const result = await reach(actions.remove(note.id));
      // Replaces the note's own page, so Back does not return to something that is gone; the list offers Undo.
      if (result.ok) router.replace(`${basePath}?deleted=${note.id}`);
      else {
        deleted.current = false;
        setStatus(result.error);
      }
    });
  }

  return (
    <article
      aria-labelledby={titleId}
      className="mx-auto grid max-w-[1120px] gap-x-12 gap-y-8 px-4 pt-0.5 pb-16 rail:px-9 rail:pt-8 min-[1100px]:grid-cols-[minmax(0,1fr)_280px]"
    >
      <div className="min-w-0">
        <div className="flex min-h-8 items-center justify-between gap-3 max-rail:min-h-11 max-rail:pr-9">
          <Link
            href={basePath}
            {...{ [OWN_FLUSH]: "" }}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              // Back to wherever the note was opened from (a search, a filtered list, a day), else the list. The
              // page is rendered from saved notes, so the last words go out before it loads.
              e.preventDefault();
              const leave = () => (window.history.length > 1 ? router.back() : router.push(basePath));
              if (!hasUnsaved(autosave.state())) return leave();
              void autosave.flush().then(() => {
                if (autosave.state().kind !== "failed") leave();
              });
            }}
            className="-ml-1.5 inline-flex items-center gap-1 rounded-md py-1 pr-2 pl-1 text-[13px] text-ink-2 hover:bg-hover active:bg-press hover:text-ink max-rail:min-h-11 max-rail:text-[16px] max-rail:text-ink"
          >
            <BackIcon />
            Back
          </Link>
          <SaveStatus state={saveState} onRetry={() => void autosave.retry()} />
        </div>

        <h1 id={titleId} className="sr-only">
          {title.trim() || "Untitled note"}
        </h1>
        <textarea
          ref={titleField}
          rows={1}
          value={title}
          aria-label="Title"
          placeholder="Untitled note"
          maxLength={NOTE_TITLE_MAX}
          onChange={(e) => {
            const next = e.target.value.replace(/\s*\n\s*/g, " ");
            setTitle(next);
            edit({ title: next });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.closest("article")?.querySelector<HTMLElement>("[contenteditable=true]")?.focus();
            }
          }}
          onBlur={() => void autosave.flush()}
          className="mt-4 block w-full resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-0 py-1 font-display text-[clamp(28px,3.2vw,40px)] leading-[1.15] font-medium tracking-[-0.015em] text-ink [field-sizing:content] placeholder:text-ink-3 focus:border-transparent"
        />
        <p className="mt-1 text-[13px] text-ink-3 tabular">{view.edited}</p>

        <div className="mt-6">
          <RichText
            initial={note.body}
            labelledBy={titleId}
            onChange={(body) => edit({ body })}
            onBlur={() => void autosave.flush()}
            refs={refs}
          />
        </div>
      </div>

      <aside aria-label="About this note" className="grid content-start gap-8 border-t border-rule pt-6 min-[1100px]:border-t-0 min-[1100px]:pt-14">
        <div className="grid gap-1.5">
          <label htmlFor={areaFieldId} className="text-[13px] text-ink-3">
            Area
          </label>
          <select
            id={areaFieldId}
            value={areaId ?? ""}
            onChange={(e) => changeArea(e.target.value)}
            className="-ml-2 max-w-full justify-self-start rounded-md border border-transparent bg-transparent py-1 pr-1 pl-1.5 text-ink hover:border-rule-soft focus:border-field focus:bg-sheet"
          >
            <option value="">None</option>
            {view.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <p role="status" className="min-h-5 text-[13px] text-ink-2">
            {status}
          </p>
        </div>

        <Connected noteId={note.id} rows={view.connected} actions={actions} />

        <LinkedFrom rows={view.backlinks} look="aside" />

        <div className="border-t border-rule pt-4">
          <ConfirmDelete label="Delete this note" prompt="Delete this note?" onConfirm={remove} />
        </div>
      </aside>
    </article>
  );
}
