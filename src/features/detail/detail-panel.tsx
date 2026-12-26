import { addAreaAction, setAreaColorAction } from "@/features/account/actions";
import { restoreItemsAction } from "@/features/actions/actions";
import { createLinkedNoteAction, linkItemsAction, searchItemsAction, unlinkItemsAction } from "@/features/notes/actions";
import { linkedNotes, loadBacklinks } from "@/features/notes/commands";
import { getClock, getNow, getTimeZone } from "@/features/day/server";
import { setDoneAction } from "@/features/today/actions";
import { addTagAction, removeTagAction } from "@/features/tags/actions";
import { parseItemKey } from "@/domain/item-key";
import { getReadRepo } from "@/lib/items";
import { getNotesRepo } from "@/lib/notes";
import {
  addSubtaskAction,
  clearTimeAction,
  deleteItemAction,
  promoteSubtaskAction,
  renameItemAction,
  restoreOccurrenceAction,
  setAreaAction,
  setDueAction,
  setEstimateAction,
  setFirstDayAction,
  setRepeatAction,
  setTimeAction,
  setTypeAction,
  stopRepeatingAction,
  unplanAction,
} from "./actions";
import { planAction } from "@/features/inbox/actions";
import { reorderChildrenAction } from "@/features/order/actions";
import { saveTemplateAction } from "@/features/templates/actions";
import { pinStateFor } from "@/features/countdowns/server";
import { addSessionsAction, dropSessionsAction, proposeSessionsAction } from "@/features/sessions/actions";
import { PinRow } from "@/features/countdowns/pin-row";
import { GoalField } from "@/features/goals/goal-field";
import { getGoalField } from "@/features/goals/server";
import { ClassField } from "@/features/coursework/class-field";
import { getClassField } from "@/features/coursework/server";
import { loadDetail } from "./commands";
import { DetailSheet, MissingItem } from "./detail-sheet-lazy";
import type { DetailActions } from "./model";

const actions: DetailActions = {
  rename: renameItemAction,
  setDone: setDoneAction,
  setArea: setAreaAction,
  plan: planAction,
  unplan: unplanAction,
  setTime: setTimeAction,
  setType: setTypeAction,
  setDue: setDueAction,
  setEstimate: setEstimateAction,
  sessions: { propose: proposeSessionsAction, add: addSessionsAction, drop: dropSessionsAction },
  clearTime: clearTimeAction,
  setFirstDay: setFirstDayAction,
  addSubtask: addSubtaskAction,
  reorder: reorderChildrenAction,
  promote: promoteSubtaskAction,
  remove: deleteItemAction,
  restoreItems: restoreItemsAction,
  setRepeat: setRepeatAction,
  stopRepeating: stopRepeatingAction,
  restore: restoreOccurrenceAction,
  addTag: addTagAction,
  removeTag: removeTagAction,
  newLinkedNote: createLinkedNoteAction,
  linkNote: linkItemsAction,
  unlinkNote: unlinkItemsAction,
  searchNotes: searchItemsAction,
  addArea: addAreaAction,
  setAreaColor: setAreaColorAction,
  saveTemplate: saveTemplateAction,
};

/** Renders the selected item, or one occurrence of a repeating item, or nothing when nothing is selected. */
export async function DetailPanel({ itemId }: { itemId: string | null }) {
  const key = parseItemKey(itemId);
  if (!key) return null;
  const [repo, notes, timeZone, clock] = await Promise.all([getReadRepo(), getNotesRepo(), getTimeZone(), getClock()]);
  const view = await loadDetail(repo, key, await getNow(), timeZone, clock);
  if (!view) return <MissingItem />;
  const [linked, backlinks, goal, cls] = await Promise.all([
    linkedNotes(notes, view.notesFor),
    loadBacklinks(notes, view.notesFor),
    getGoalField(itemId!),
    getClassField(itemId!, timeZone),
  ]);
  // Left out where the account has no goals (or no classes) yet, so a missing migration never shows a control that cannot work.
  const goalSlot =
    goal || cls ? (
      <>
        {goal && <GoalField itemKey={itemId!} choices={goal.choices} current={goal.current} />}
        {cls && <ClassField itemKey={itemId!} field={cls} />}
      </>
    ) : null;
  // Keyed by the key it was opened with: the first "This one" change to an
  // occurrence stores it under a new id, and the sheet must not remount then.
  const pin = await pinStateFor(itemId, timeZone);
  return (
    <DetailSheet
      key={itemId}
      view={view}
      actions={actions}
      linkedNotes={linked}
      backlinks={backlinks}
      goalSlot={goalSlot}
      countdownRow={pin ? <PinRow id={view.item.id} title={view.item.title} state={pin} /> : undefined}
    />
  );
}
