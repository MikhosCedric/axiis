"use client";

import { TaskItem, TaskList } from "@tiptap/extension-list";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "next/link";
import { Children, useId, useRef, useState, type ReactNode } from "react";
import styles from "./editor.module.css";
import {
  BoldIcon,
  BulletListIcon,
  ChecklistIcon,
  CodeIcon,
  HeadingIcon,
  ItalicIcon,
  LinkIcon,
  NumberedListIcon,
  OpenIcon,
  QuoteIcon,
  SubheadingIcon,
} from "./icons";
import { RefMenu, type OpenRef, type RefActions } from "./ref-menu";
import { openRef, parseRef } from "./refs";
import { safeHref } from "./safe-href";

export const LINK_REL = "noopener noreferrer nofollow";
const PLACEHOLDER = "Write what is worth keeping. Headings, lists and links are in the bar above. Type [[ to link a task or note.";

const isWebLink = (url: string) => safeHref(url) !== null;
/** A link may point at the web or, written by the `[[` autocomplete, at an item in Axiis. Only web links are made by typing a URL. */
const isAllowed = (url: string) => isWebLink(url) || parseRef(url) !== null;

/** The open `[[` just before an empty selection in ordinary text, placed under its start, or null. */
function findOpenRef(e: Editor, box: HTMLElement | null): OpenRef | null {
  const { selection } = e.state;
  const { $from } = selection;
  if (!selection.empty || $from.parent.type.spec.code || !box) return null;
  const query = openRef($from.parent.textBetween(0, $from.parentOffset, undefined, "￼"));
  if (query === null) return null;
  const from = selection.from - query.length - 2;
  const at = e.view.coordsAtPos(from);
  const frame = box.getBoundingClientRect();
  const width = Math.min(352, frame.width);
  return { query, from, top: at.bottom - frame.top + 4, left: Math.max(0, Math.min(at.left - frame.left, frame.width - width)) };
}

const tool =
  "grid size-8 pointer-coarse:size-11 max-rail:h-10! max-rail:w-auto! max-rail:min-w-[30px] max-rail:flex-1 flex-none place-items-center rounded-md text-ink-2 hover:bg-hover active:bg-press hover:text-ink aria-pressed:bg-ink aria-pressed:text-paper";

function Tool({ label, keys, pressed, onClick, children }: { label: string; keys?: string; pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-keyshortcuts={keys}
      title={keys ? `${label} (${keys.replace("Control", "Ctrl")})` : label}
      // Keeps the editor's selection while the pointer is down on the button.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={tool}
    >
      {children}
    </button>
  );
}

/** A named run of tools. The name is spoken only: the divider and the icons carry the grouping on screen. */
function ToolGroup({ name, children }: { name: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-none items-center gap-0.5 max-rail:gap-0" style={{ flexGrow: Children.count(children) }}>
      <span id={id} className="sr-only">
        {name}
      </span>
      {children}
    </div>
  );
}

function useMarks(editor: Editor | null) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e?.isActive("heading", { level: 2 }) ?? false,
      h3: e?.isActive("heading", { level: 3 }) ?? false,
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      bullet: e?.isActive("bulletList") ?? false,
      ordered: e?.isActive("orderedList") ?? false,
      tasks: e?.isActive("taskList") ?? false,
      quote: e?.isActive("blockquote") ?? false,
      code: e?.isActive("codeBlock") ?? false,
      href: (e?.getAttributes("link").href as string | undefined) ?? null,
    }),
  });
}

/** Inline field for adding, changing or removing the link on the selection. */
function LinkField({ editor, initial, onClose }: { editor: Editor; initial: string; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  function apply() {
    const href = value.trim() ? safeHref(value) : null;
    if (value.trim() && !href) {
      setError("Links can start with http, https or mailto.");
      return;
    }
    // Building a chain focuses the editor at once, so it waits until the link is known to be good.
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!href) chain.unsetLink().run();
    else if (editor.state.selection.empty && !editor.isActive("link")) {
      chain.insertContent({ type: "text", text: value.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
    onClose();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1">
      <label htmlFor={id} className="text-[13px] text-ink-3">
        Link
      </label>
      <input
        id={id}
        autoFocus
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            editor.commands.focus();
            onClose();
          }
        }}
        type="url"
        inputMode="url"
        placeholder="https://"
        aria-invalid={error !== null}
        aria-describedby={`${id}-hint`}
        className="min-w-0 flex-1 basis-48 rounded-md border border-field bg-sheet px-2 py-1 text-ink"
      />
      <button type="button" onClick={apply} className="rounded-md px-2 py-1 font-medium text-ink hover:bg-hover active:bg-press">
        {value.trim() ? "Apply" : "Remove link"}
      </button>
      <p id={`${id}-hint`} className="w-full text-[13px] text-ink-2">
        {error ?? "Enter to apply, Escape to go back to writing."}
      </p>
    </div>
  );
}

/**
 * The note body. Only the initial content is read: after that the editor owns
 * its document and reports each change through `onChange`.
 */
export function RichText({
  initial,
  labelledBy,
  onChange,
  onBlur,
  refs,
}: {
  initial: unknown | null;
  labelledBy: string;
  onChange: (doc: unknown) => void;
  onBlur: () => void;
  /** Turns on the `[[` autocomplete. */
  refs?: RefActions;
}) {
  const [linking, setLinking] = useState(false);
  const openLink = useRef(() => setLinking(true));
  const [ref, setRef] = useState<OpenRef | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const dismissedAt = useRef<number | null>(null);
  const menuKeys = useRef<((e: KeyboardEvent) => boolean) | null>(null);
  // The editor's callbacks are fixed when it is made, so this is too; whether `[[` is on is read once.
  const [watchRefs] = useState(() => {
    const on = Boolean(refs);
    return (e: Editor) => {
      if (!on) return;
      const found = findOpenRef(e, box.current);
      if (!found) dismissedAt.current = null;
      const shown = found && found.from !== dismissedAt.current ? found : null;
      setRef((was) => (!shown ? null : was && was.query === shown.query && was.from === shown.from ? was : shown));
    };
  });
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          isAllowedUri: isAllowed,
          shouldAutoLink: isWebLink,
          HTMLAttributes: { rel: LINK_REL, target: null },
        },
      }),
      TaskList,
      TaskItem.configure({
        nested: false,
        a11y: { checkboxLabel: (node, checked) => `${node.textContent || "Empty item"}: ${checked ? "done" : "not done"}` },
      }),
      Placeholder.configure({ placeholder: PLACEHOLDER }),
    ],
    content: (initial as object | null) ?? undefined,
    editorProps: {
      attributes: { class: styles.prose, "aria-labelledby": labelledBy, "aria-multiline": "true", role: "textbox" },
      handleKeyDown: (_view, event) => {
        if (menuKeys.current?.(event)) {
          event.preventDefault();
          return true;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          openLink.current();
          return true;
        }
        return false;
      },
    },
    // A server action argument must be plain data. tiptap 3.33's getJSON() hands back attrs that are not (they went over
    // the wire as the "$T" placeholder), so the document is copied through JSON before it leaves the editor.
    onUpdate: ({ editor: e }) => {
      onChange(JSON.parse(JSON.stringify(e.getJSON())));
      watchRefs(e);
    },
    onSelectionUpdate: ({ editor: e }) => watchRefs(e),
    onBlur: () => {
      setRef(null);
      onBlur();
    },
  });
  const marks = useMarks(editor);

  const run = (command: (e: Editor) => void) => () => {
    if (editor) command(editor);
  };
  const chain = (e: Editor) => e.chain().focus();

  return (
    <div className={styles.measure}>
      <div className={`surface sticky top-12 z-10 max-w-full px-1.5 py-1 text-[14px] max-rail:py-0.5 rail:top-2 ${linking ? "" : "rail:w-fit"}`}>
        {linking && editor ? (
          <LinkField editor={editor} initial={marks?.href ?? ""} onClose={() => setLinking(false)} />
        ) : (
          <div role="group" aria-label="Formatting" className="flex items-center gap-x-1 overflow-x-auto">
            <ToolGroup name="Type">
              <Tool label="Heading" pressed={!!marks?.h2} onClick={run((e) => chain(e).toggleHeading({ level: 2 }).run())}>
                <HeadingIcon />
              </Tool>
              <Tool label="Subheading" pressed={!!marks?.h3} onClick={run((e) => chain(e).toggleHeading({ level: 3 }).run())}>
                <SubheadingIcon />
              </Tool>
              <Tool label="Quote" pressed={!!marks?.quote} onClick={run((e) => chain(e).toggleBlockquote().run())}>
                <QuoteIcon />
              </Tool>
              <Tool label="Code" pressed={!!marks?.code} onClick={run((e) => chain(e).toggleCodeBlock().run())}>
                <CodeIcon />
              </Tool>
            </ToolGroup>
            <span aria-hidden="true" className="mx-1 h-4 w-px flex-none bg-rule-soft max-rail:mx-0.5" />
            <ToolGroup name="Style">
              <Tool label="Bold" keys="Control+B" pressed={!!marks?.bold} onClick={run((e) => chain(e).toggleBold().run())}>
                <BoldIcon />
              </Tool>
              <Tool label="Italic" keys="Control+I" pressed={!!marks?.italic} onClick={run((e) => chain(e).toggleItalic().run())}>
                <ItalicIcon />
              </Tool>
              <Tool label="Link" keys="Control+K" pressed={!!marks?.href} onClick={() => setLinking(true)}>
                <LinkIcon />
              </Tool>
            </ToolGroup>
            <span aria-hidden="true" className="mx-1 h-4 w-px flex-none bg-rule-soft max-rail:mx-0.5" />
            <ToolGroup name="Lists">
              <Tool label="Bulleted list" pressed={!!marks?.bullet} onClick={run((e) => chain(e).toggleBulletList().run())}>
                <BulletListIcon />
              </Tool>
              <Tool label="Numbered list" pressed={!!marks?.ordered} onClick={run((e) => chain(e).toggleOrderedList().run())}>
                <NumberedListIcon />
              </Tool>
              <Tool label="Checklist" pressed={!!marks?.tasks} onClick={run((e) => chain(e).toggleTaskList().run())}>
                <ChecklistIcon />
              </Tool>
            </ToolGroup>
            {marks?.href && safeHref(marks.href) && (
              <a
                href={safeHref(marks.href) ?? undefined}
                target="_blank"
                rel={LINK_REL}
                className="ml-1 inline-flex min-w-0 flex-none items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-ink-2 hover:bg-hover active:bg-press hover:text-ink"
              >
                <OpenIcon />
                Open link
              </a>
            )}
            {marks?.href && parseRef(marks.href) && (
              <Link
                href={marks.href}
                className="ml-1 inline-flex min-w-0 flex-none items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-ink-2 hover:bg-hover active:bg-press hover:text-ink"
              >
                <OpenIcon />
                Open
              </Link>
            )}
          </div>
        )}
      </div>
      <div ref={box} className="relative">
        <EditorContent editor={editor} className="pt-4" />
        {editor && refs && ref && (
          <RefMenu
            key={ref.from}
            editor={editor}
            open={ref}
            actions={refs}
            bindKeys={(handler) => {
              menuKeys.current = handler;
            }}
            onClose={() => {
              dismissedAt.current = ref.from;
              setRef(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
