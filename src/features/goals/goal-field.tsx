"use client";

import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { Swatch } from "@/components/color-picker";
import { Picker } from "@/components/picker";
import { GoIcon } from "@/features/detail/icons";
import type { GoalId } from "@/domain/goal";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";
import { linkToGoalAction, unlinkFromGoalAction } from "./actions";
import { goalHref, type GoalChoice } from "./model";

export type GoalFieldActions = {
  link: (goalId: string, keys: string[]) => Promise<ActionResult>;
  unlink: (keys: string[]) => Promise<ActionResult>;
};

const serverActions: GoalFieldActions = { link: linkToGoalAction, unlink: unlinkFromGoalAction };

/**
 * The detail panel's Goal chip: which goal this item rolls up into, or none. Choosing a goal links the item to it
 * (taking it out of any other); "No goal" takes it out. A goal that is completed or archived still shows while the
 * item is in it, so the chip never reads as empty when it is not.
 */
export function GoalField({
  itemKey,
  choices,
  current,
  actions = serverActions,
}: {
  itemKey: string;
  choices: GoalChoice[];
  current: { id: GoalId; title: string } | null;
  actions?: GoalFieldActions;
}) {
  const [value, setValue] = useOptimistic<string, string>(current?.id ?? "", (_, next) => next);
  const [status, setStatus] = useState<string | null>(null);
  const known = current && !choices.some((c) => c.id === current.id) ? [{ id: current.id, title: current.title, areaColor: null }] : [];

  function change(next: string) {
    setStatus(null);
    startTransition(async () => {
      setValue(next);
      const result = await reach(next ? actions.link(next, [itemKey]) : actions.unlink([itemKey]));
      setStatus(result.ok ? null : result.error);
    });
  }

  return (
    <>
      <span className="inline-flex min-w-0 items-center gap-2">
        <Picker
          label="Goal"
          value={value}
          options={[
            { value: "", label: "No goal", icon: <Swatch color={null} size={10} /> },
            ...[...known, ...choices].map((g) => ({ value: g.id, label: g.title, icon: <Swatch color={g.areaColor} size={10} /> })),
          ]}
          onChange={change}
        />
        {value && (
          <Link href={goalHref(value)} aria-label="Open the goal" title="Open the goal" className="-ml-1.5 grid size-8 flex-none place-items-center rounded-full text-ink-3 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:size-11">
            <GoIcon />
          </Link>
        )}
      </span>
      <span role="status" className="text-[13px] text-ink-2 empty:hidden">
        {status}
      </span>
    </>
  );
}
