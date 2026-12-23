"use client";

import { addAreaAction } from "@/features/account/actions";
import { clearTimeAction, deleteItemAction, renameItemAction, restoreOccurrenceAction, setAreaAction, setTimeAction, setTypeAction, unplanAction } from "@/features/detail/actions";
import { planAction } from "@/features/inbox/actions";
import { createLinkedNoteAction } from "@/features/notes/actions";
import { addTagAction, removeTagAction } from "@/features/tags/actions";
import { setDoneAction } from "@/features/today/actions";
import { duplicateItemAction, itemsTextAction, placeFreeAction, restoreItemsAction, setDuesAction, tagChoicesAction } from "./actions";
import { setCountdownAction } from "@/features/countdowns/actions";
import { saveTemplateAction } from "@/features/templates/actions";
import { currentGoalAction, linkToGoalAction, unlinkFromGoalAction } from "@/features/goals/actions";
import type { QuickActions } from "./context";

export const serverActions: QuickActions = {
  setDone: setDoneAction,
  rename: renameItemAction,
  plan: planAction,
  unplan: unplanAction,
  setTime: setTimeAction,
  clearTime: clearTimeAction,
  placeFree: placeFreeAction,
  setArea: setAreaAction,
  addArea: addAreaAction,
  addTag: addTagAction,
  removeTag: removeTagAction,
  remove: deleteItemAction,
  restore: restoreItemsAction,
  unskip: restoreOccurrenceAction,
  duplicate: duplicateItemAction,
  addNote: createLinkedNoteAction,
  setType: setTypeAction,
  tagChoices: tagChoicesAction,
  copyText: itemsTextAction,
  setDues: setDuesAction,
  saveTemplate: saveTemplateAction,
  setCountdown: setCountdownAction,
  currentGoal: currentGoalAction,
  linkGoal: linkToGoalAction,
  unlinkGoal: unlinkFromGoalAction,
};
