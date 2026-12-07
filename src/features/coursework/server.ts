import { getNow, getTimeZone } from "@/features/day/server";
import { getItemsRepo } from "@/lib/items";
import { getTimetableRepo } from "@/lib/timetable";
import { classFieldFor, loadClassPage, type ClassField, type ClassPage } from "./commands";

/** Server only. One class page, or null when there is no such class or the timetable is not there. */
export async function getClassPage(id: string): Promise<ClassPage | null> {
  try {
    return await loadClassPage(await getItemsRepo(), await getTimetableRepo(), id, await getNow(), await getTimeZone());
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** Server only. The detail panel's class row, or null to leave it out (no timetable, no classes, a failed read). */
export async function getClassField(itemKey: string, timeZone?: string): Promise<ClassField | null> {
  try {
    return await classFieldFor(await getItemsRepo(), await getTimetableRepo(), itemKey, timeZone ?? (await getTimeZone()));
  } catch (error) {
    console.error(error);
    return null;
  }
}
