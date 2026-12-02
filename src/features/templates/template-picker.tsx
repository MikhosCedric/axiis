"use client";

import { useState, useTransition } from "react";
import type { ItemId } from "@/domain/item";
import { reach } from "@/lib/reach";
import { insertTemplateAction } from "./actions";
import type { InsertTemplateResult } from "./commands";
import { useTemplates } from "./context";

/**
 * "New from template": a plain menu of the account's templates. Choosing one makes a fresh copy with no day and
 * hands its id on, so the page can open it. Not drawn while the account has no templates, or the feature is hidden.
 */
export function TemplatePicker({
  onMade,
  insert = insertTemplateAction,
}: {
  onMade: (id: ItemId) => void;
  insert?: (id: string) => Promise<InsertTemplateResult>;
}) {
  const templates = useTemplates();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!templates?.length) return null;

  return (
    <span className="inline-flex flex-col items-end">
      <label className="sr-only" htmlFor="template-picker">
        New from template
      </label>
      <select
        id="template-picker"
        value=""
        disabled={pending}
        onChange={(e) => {
          const id = e.target.value;
          if (!id) return;
          setError(null);
          startTransition(async () => {
            const result = await reach(insert(id));
            if (result.ok) onMade(result.id);
            else setError(result.error);
          });
        }}
        className="h-8 max-w-[14rem] rounded-md border border-field bg-sheet px-2 text-[13px] font-medium text-ink hover:bg-hover pointer-coarse:h-11"
      >
        <option value="">{pending ? "Adding…" : "New from template…"}</option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <span role="status" className="text-[13px] text-ink empty:hidden">
        {error}
      </span>
    </span>
  );
}
