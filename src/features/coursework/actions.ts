"use server";

import { refresh } from "@/lib/refresh";
import { getCountdownStore } from "@/features/countdowns/server";
import { getNow, getTimeZone } from "@/features/day/server";
import type { ActionResult } from "@/features/today/commands";
import { getItemsRepo } from "@/lib/items";
import { getTimetableRepo } from "@/lib/timetable";
import { addClassStep, linkToClass, setExam, unlinkFromClass, type StepResult } from "./commands";
import { countdownPins } from "./pins";

// The repos are bound to the signed-in user's session and RLS scopes every write, so ids from the client can
// only reach the caller's own rows. Inputs arrive untyped and are parsed by the commands.

function refreshed<R extends { ok: boolean }>(result: R): R {
  if (result.ok) refresh();
  return result;
}

export async function linkToClassAction(key: string, classId: string): Promise<ActionResult> {
  return refreshed(await linkToClass(await getItemsRepo(), await getTimetableRepo(), key, classId, await getTimeZone()));
}

export async function unlinkFromClassAction(key: string): Promise<ActionResult> {
  return refreshed(await unlinkFromClass(await getItemsRepo(), await getTimetableRepo(), key, await getTimeZone()));
}

export async function setExamAction(key: string, exam: boolean): Promise<ActionResult> {
  const [items, tt, store, now, timeZone] = await Promise.all([getItemsRepo(), getTimetableRepo(), getCountdownStore(), getNow(), getTimeZone()]);
  return refreshed(await setExam(items, tt, countdownPins(store, items, now, timeZone), key, exam, timeZone));
}

export async function addClassStepAction(classId: string, text: string): Promise<StepResult> {
  return refreshed(await addClassStep(await getItemsRepo(), await getTimetableRepo(), classId, text, await getNow(), await getTimeZone()));
}
