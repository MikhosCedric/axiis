import Link from "next/link";
import { useId } from "react";
import { LinkIcon } from "./icons";
import { TYPE_WORD, type ConnectedRow } from "./model";

/**
 * "Linked from": the live notes and items that link to this one, each opening it. Read only and quiet:
 * the link is removed from the item that made it. In the detail panel it hides when empty; beside a note
 * it says so.
 */
export function LinkedFrom({ rows, look }: { rows: ConnectedRow[]; look: "panel" | "aside" }) {
  const headingId = useId();
  if (look === "panel" && rows.length === 0) return null;

  const list = (
    <ul className={`grid grid-cols-[minmax(0,1fr)] ${look === "panel" ? "pl-7" : "border-t border-rule-soft"}`}>
      {rows.map((r) => (
        <li key={r.linkId} className={look === "aside" ? "border-b border-rule-soft py-1" : undefined}>
          <Link
            href={r.href}
            className={`flex min-w-0 items-baseline gap-2 rounded-md hover:bg-hover active:bg-press pointer-coarse:min-h-11 pointer-coarse:items-center ${look === "panel" ? "-ml-2 px-2 py-1" : "px-1 py-0.5"}`}
          >
            <span className={`min-w-0 flex-1 truncate ${r.done ? "text-ink-3" : ""}`}>{r.title}</span>
            <span className="flex-none text-[13px] text-ink-3">
              {TYPE_WORD[r.type]}
              {r.done ? ", done" : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  if (look === "panel") {
    return (
      <section aria-labelledby={headingId} className="grid gap-0.5">
        <div className="flex min-h-9 items-center gap-3 pointer-coarse:min-h-11">
          <span aria-hidden="true" className="grid w-4 place-items-center text-ink-3">
            <LinkIcon />
          </span>
          <h3 id={headingId} className="min-w-0 flex-1 text-[13px] font-medium text-ink-2">
            Linked from
          </h3>
        </div>
        {list}
      </section>
    );
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h2 id={headingId} className="font-display text-lg font-medium">
        Linked from
      </h2>
      {rows.length === 0 ? <p className="text-ink-2">Nothing links to this note yet. Type [[ in another note to link it here.</p> : list}
    </section>
  );
}
