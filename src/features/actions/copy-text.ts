import type { ItemType, LocalDate } from "@/domain/item";
import { formatDayIn } from "@/features/today/format";

/** What an item's text copy says: its title, whether it is done, its deadline and its lines. */
export type TextItem = {
  type: ItemType;
  title: string;
  done: boolean;
  dueOn: LocalDate | null;
  /** Subtasks, or a checklist's lines, in their order. */
  lines: readonly { title: string; done: boolean }[];
};

/** One line, with a box for anything that can be done; a note has none. Newlines in a title would break the list. */
function line(type: ItemType, title: string, done: boolean): string {
  const clean = title.replace(/\s+/g, " ").trim();
  return type === "note" ? `- ${clean}` : `- [${done ? "x" : " "}] ${clean}`;
}

/**
 * An item as Markdown, to paste into an email, a chat or another notes app: a task list line, its due date in
 * words (with the year when it is not this one), and its lines indented under it.
 */
export function itemMarkdown(item: TextItem, today: LocalDate): string {
  const due = item.dueOn ? ` (due ${formatDayIn(item.dueOn, today)})` : "";
  return [line(item.type, item.title, item.done) + due, ...item.lines.map((l) => `  ${line("task", l.title, l.done)}`)].join("\n");
}

/** Several items, one after another, as one Markdown list. */
export function itemsMarkdown(items: readonly TextItem[], today: LocalDate): string {
  return items.map((i) => itemMarkdown(i, today)).join("\n");
}

/** What the note under the page says after a copy. */
export function copiedWords(count: number, title?: string): string {
  if (count === 1 && title) return `${title} is copied as text.`;
  return count === 1 ? "1 item is copied as text." : `${count} items are copied as text.`;
}
