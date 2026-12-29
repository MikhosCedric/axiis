"use client";

import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { Swatch } from "@/components/color-picker";
import { Picker } from "@/components/picker";
import { GoIcon } from "@/features/detail/icons";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";
import { linkToClassAction, setExamAction, unlinkFromClassAction } from "./actions";
import type { ClassField as Field } from "./commands";
import { classHref } from "./model";

export type ClassFieldActions = {
  link: (key: string, classId: string) => Promise<ActionResult>;
  unlink: (key: string) => Promise<ActionResult>;
  setExam: (key: string, exam: boolean) => Promise<ActionResult>;
};

const serverActions: ClassFieldActions = { link: linkToClassAction, unlink: unlinkFromClassAction, setExam: setExamAction };

const quiet = "text-[13px] font-medium text-ink-2 underline decoration-rule underline-offset-3 hover:text-ink";

/**
 * The detail panel's Class chip. For a class (or one time it meets) it is a link to the class's page; for a task,
 * checklist or note it picks the one class the item is coursework for, and for linked one-off work it carries the
 * Exam switch, which pins the item as a countdown.
 */
export function ClassField({ itemKey, field, actions = serverActions }: { itemKey: string; field: Field; actions?: ClassFieldActions }) {
  if (field.kind === "class") {
    return (
      <Link href={classHref(field.classId)} className={quiet}>
        Open the class page
      </Link>
    );
  }
  return <WorkField itemKey={itemKey} field={field} actions={actions} />;
}

function WorkField({ itemKey, field, actions }: { itemKey: string; field: Extract<Field, { kind: "work" }>; actions: ClassFieldActions }) {
  const [value, setValue] = useOptimistic<string, string>(field.current?.classId ?? "", (_, next) => next);
  const [exam, setExam] = useOptimistic<boolean, boolean>(field.current?.exam ?? false, (_, next) => next);
  const [status, setStatus] = useState<string | null>(null);

  function change(next: string) {
    setStatus(null);
    startTransition(async () => {
      setValue(next);
      const result = await reach(next ? actions.link(itemKey, next) : actions.unlink(itemKey));
      setStatus(result.ok ? null : result.error);
    });
  }

  function toggleExam() {
    const next = !exam;
    setStatus(null);
    startTransition(async () => {
      setExam(next);
      const result = await reach(actions.setExam(itemKey, next));
      setStatus(result.ok ? (next ? "Marked as an exam. It counts down on Today." : "No longer an exam. Its countdown is off.") : result.error);
    });
  }

  return (
    <>
      <span className="inline-flex min-w-0 items-center gap-2">
        <Picker
          label="Class"
          value={value}
          options={[
            { value: "", label: "No class", icon: <Swatch color={null} size={10} /> },
            ...field.choices.map((c) => ({ value: c.id, label: c.name, icon: <Swatch color={c.areaColor} size={10} /> })),
          ]}
          onChange={change}
        />
        {value && (
          <Link href={classHref(value)} aria-label="Open the class" title="Open the class" className="-ml-1.5 grid size-8 flex-none place-items-center rounded-full text-ink-3 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:size-11">
            <GoIcon />
          </Link>
        )}
      </span>
      {value && field.canExam && (
        <button
          type="button"
          aria-pressed={exam}
          onClick={toggleExam}
          className="inline-flex h-8 items-center rounded-full border border-rule px-3 text-[13px] font-medium text-ink-2 hover:bg-hover hover:text-ink active:bg-press aria-pressed:border-ink aria-pressed:bg-hover aria-pressed:text-ink pointer-coarse:h-11"
        >
          Exam
        </button>
      )}
      <span role="status" className="text-[13px] text-ink-2 empty:hidden">
        {status}
      </span>
    </>
  );
}
