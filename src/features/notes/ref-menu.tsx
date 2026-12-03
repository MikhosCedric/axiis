"use client";

import type { Editor } from "@tiptap/react";
import { useEffect, useId, useState } from "react";
import { reach } from "@/lib/reach";
import { ItemOption, optionMeta, useActive, useItemSearch } from "./item-search";
import type { NotesActions, SearchRow } from "./model";
import { refHref } from "./refs";

/** What the note editor hands its `[[` autocomplete: who is writing, and the writes it may make. */
export type RefActions = {
  noteId: string;
  search: NotesActions["search"];
  create: NotesActions["create"];
  link: NotesActions["link"];
};

/** An open `[[` before the caret: the words typed after it, where it starts, and where to draw the menu. */
export type OpenRef = { query: string; from: number; top: number; left: number };

type Choice = { kind: "item"; row: SearchRow } | { kind: "create"; title: string };

/**
 * The `[[` autocomplete: matching items, then "Create note" when no title matches exactly. Keys stay in the
 * editor: it passes arrows, Enter and Escape here through `bindKeys`. Picking replaces `[[words` with a link
 * to the item and links the note to it.
 */
export function RefMenu({
  editor,
  open,
  actions,
  bindKeys,
  onClose,
}: {
  editor: Editor;
  open: OpenRef;
  actions: RefActions;
  bindKeys: (handler: ((e: KeyboardEvent) => boolean) | null) => void;
  onClose: () => void;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = open.query.trim();
  const found = useItemSearch(open.query, actions.search);
  const rows = query && found ? found.rows.filter((r) => r.id !== actions.noteId) : [];
  const exact = rows.some((r) => r.title.trim().toLowerCase() === query.toLowerCase());
  const choices: Choice[] = [...rows.map((row): Choice => ({ kind: "item", row })), ...(query && !exact ? [{ kind: "create", title: query } as Choice] : [])];
  const [active, setActive] = useActive(found, choices.length);
  const settled = query !== "" && found?.query === query;

  function insert(item: { id: string; type: SearchRow["type"] }, title: string, from: number, typed: string) {
    const to = from + typed.length;
    // The text may have changed while a new note was being made; then the link goes where the caret is.
    const range = editor.state.doc.textBetween(from, Math.min(to, editor.state.doc.content.size), "\n") === typed ? { from, to } : editor.state.selection.from;
    editor
      .chain()
      .focus()
      .insertContentAt(range, [
        { type: "text", text: title, marks: [{ type: "link", attrs: { href: refHref(item) } }] },
        { type: "text", text: " " },
      ])
      .run();
    void reach(actions.link(actions.noteId, item.id));
  }

  async function choose(choice: Choice | undefined) {
    if (!choice || creating) return;
    const typed = `[[${open.query}`;
    if (choice.kind === "item") {
      onClose();
      insert(choice.row, choice.row.title, open.from, typed);
      return;
    }
    setCreating(true);
    setError(null);
    const made = await reach(actions.create(choice.title));
    setCreating(false);
    if (!made.ok) {
      setError(made.error);
      return;
    }
    onClose();
    insert({ id: made.id, type: "note" }, choice.title, open.from, typed);
  }

  const keys = (e: KeyboardEvent): boolean => {
    if (e.key === "Escape") {
      onClose();
      return true;
    }
    if (choices.length === 0) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      setActive(active + (e.key === "ArrowDown" ? 1 : -1));
      return true;
    }
    if (e.key === "Enter" || e.key === "Tab") {
      void choose(choices[active]);
      return true;
    }
    return false;
  };

  useEffect(() => {
    bindKeys(keys);
    return () => bindKeys(null);
  });

  // The editor is the combobox's field: it names the list and the option the keys are on.
  const activeId = choices.length > 0 ? optionId(active) : null;
  useEffect(() => {
    const dom = editor.view.dom;
    dom.setAttribute("aria-controls", listId);
    if (activeId) dom.setAttribute("aria-activedescendant", activeId);
    else dom.removeAttribute("aria-activedescendant");
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    };
  }, [editor, listId, activeId]);

  const hint = error ?? (creating ? "Making the note" : !query ? "Type a title to link a task or note." : settled && rows.length === 0 ? "Nothing matches that yet." : null);

  return (
    <div className="surface absolute z-20 grid w-[min(22rem,100%)] gap-1 p-1 text-[14px]" style={{ top: open.top, left: open.left }}>
      <ul id={listId} role="listbox" aria-label="Link to" className={choices.length ? "grid grid-cols-[minmax(0,1fr)]" : "hidden"}>
        {choices.map((c, i) => (
          <ItemOption
            key={c.kind === "item" ? c.row.id : "create"}
            id={optionId(i)}
            selected={i === active}
            title={c.kind === "item" ? c.row.title : `Create note “${c.title}”`}
            meta={c.kind === "item" ? optionMeta(c.row) : "New note, linked here"}
            onPick={() => void choose(c)}
            onHover={() => setActive(i)}
          />
        ))}
      </ul>
      <p role="status" className="px-2 py-1 text-[13px] text-ink-2 empty:hidden">
        {hint}
      </p>
    </div>
  );
}
