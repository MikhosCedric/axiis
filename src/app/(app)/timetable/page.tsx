import type { Metadata } from "next";
import { getTimeZone, getTodayDate } from "@/features/day/server";
import { getAreas } from "@/features/filter/server";
import { addClassAction, removeClassAction, saveBreaksAction, saveTermAction, updateClassAction } from "@/features/timetable/actions";
import { loadTimetable, suggestedTerm } from "@/features/timetable/commands";
import { TimetableScreen } from "@/features/timetable/timetable-view";
import { getItemsRepo } from "@/lib/items";
import { getTimetableRepo } from "@/lib/timetable";

export const metadata: Metadata = { title: "Timetable" };

export default async function TimetablePage() {
  const [today, timeZone, areas] = await Promise.all([getTodayDate(), getTimeZone(), getAreas()]);
  let view;
  try {
    view = await loadTimetable(await getItemsRepo(), await getTimetableRepo(), timeZone);
  } catch (error) {
    // Before migration 0023 the page says so rather than failing.
    console.error(error);
    return (
      <div className="mx-auto max-w-[880px] px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
        <h1 className="headline">Timetable</h1>
        <p className="mt-3 max-w-[60ch] text-ink-2">The timetable is not available right now. Your calendar is unaffected. Try again in a little while.</p>
      </div>
    );
  }
  return (
    <TimetableScreen
      view={view}
      areas={areas.map((a) => ({ id: a.id, name: a.name, color: a.color }))}
      today={today}
      suggested={suggestedTerm(today)}
      actions={{
        saveTerm: saveTermAction,
        saveBreaks: saveBreaksAction,
        addClass: addClassAction,
        updateClass: updateClassAction,
        removeClass: removeClassAction,
      }}
    />
  );
}
