"use client";

import { startTransition, useId, useOptimistic, useState } from "react";
import { TEMPLATE_NAME_MAX, type TemplateSummary } from "@/domain/template-name";
import { ConfirmDelete } from "@/features/detail/confirm-delete";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";

export type TemplateActions = {
  rename(id: string, name: string): Promise<ActionResult>;
  remove(id: string): Promise<ActionResult>;
};

type Change = { kind: "rename"; id: string; name: string } | { kind: "remove"; id: string };

function apply(templates: readonly TemplateSummary[], change: Change): readonly TemplateSummary[] {
  return change.kind === "rename"
    ? templates.map((t) => (t.id === change.id ? { ...t, name: change.name } : t))
    : templates.filter((t) => t.id !== change.id);
}

const KIND_WORD = { checklist: "Checklist", task: "Task with subtasks" } as const;

/** Every template, renamed in place or deleted. Templates are kept from a checklist's menu or an item's details, so there is no add here. */
export function TemplatesSection({ templates, actions }: { templates: readonly TemplateSummary[]; actions: TemplateActions }) {
  const [shown, change] = useOptimistic(templates, apply);
  const [error, setError] = useState<string | null>(null);
  const prefix = useId();

  function run(optimistic: Change, work: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      change(optimistic);
      const result = await reach(work());
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section aria-labelledby={`${prefix}-heading`}>
      <h2 id={`${prefix}-heading`} className="font-display text-xl font-medium">
        Templates
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        A checklist or a task with subtasks, kept to copy again. Add one from the palette, the Lists page or by typing /t and its name.
      </p>

      {shown.length > 0 ? (
        <ul className="surface mt-4 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
          {shown.map((t) => (
            <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1 border-b border-rule-soft py-1">
              <TemplateName
                template={t}
                onSave={(name) => run({ kind: "rename", id: t.id, name }, () => actions.rename(t.id, name))}
                onError={setError}
              />
              <span className="px-2 text-[13px] whitespace-nowrap text-ink-3">{KIND_WORD[t.kind]}</span>
              <ConfirmDelete
                compact
                label={`Delete the template ${t.name}`}
                prompt="Delete this template? What was made from it stays."
                onConfirm={() => run({ kind: "remove", id: t.id }, () => actions.remove(t.id))}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 border-y border-rule py-3 text-ink-2">No templates yet. Keep one from a checklist&rsquo;s menu with Save as template.</p>
      )}

      <p role="status" className="mt-1.5 min-h-5 text-[13px] text-ink-2">
        {error}
      </p>
    </section>
  );
}

/** The template's name, editable in place. Enter or leaving the field saves; Escape puts the saved name back. */
function TemplateName({ template, onSave, onError }: { template: TemplateSummary; onSave: (name: string) => void; onError: (message: string | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit(text: string) {
    const name = text.trim();
    setDraft(null);
    if (name === template.name) return;
    if (!name) {
      onError("A template needs a name, so the old one is back.");
      return;
    }
    onSave(name);
  }

  return (
    <input
      value={draft ?? template.name}
      aria-label={`Rename the template ${template.name}`}
      title={template.name}
      maxLength={TEMPLATE_NAME_MAX}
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
