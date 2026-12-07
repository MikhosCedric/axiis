import type { Metadata } from "next";
import { cookies } from "next/headers";
import { FOCUS_COOKIE, readFocus, readTour, TOUR_COOKIE } from "@/components/shell/cookies";
import { narrowUpcoming, stripOf } from "@/features/countdowns/model";
import { getCountdowns } from "@/features/countdowns/server";
import { DayView } from "@/features/day/day-view";
import { readDayQuery } from "@/features/day/nav";
import { getDay, getNow, getTimeZone, getTodayDate } from "@/features/day/server";
import { loadDueSoon } from "@/features/day/due-soon";
import { DetailPanel } from "@/features/detail/detail-panel";
import { loadLeftover } from "@/features/day/leftover";
import { filterDay } from "@/features/filter/apply";
import { getFilter } from "@/features/filter/server";
import { TagColorsProvider } from "@/features/tags/tag-colors";
import { getReadRepo } from "@/lib/items";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: PageProps<"/today">) {
  const today = await getTodayDate();
  const { mode, itemId } = readDayQuery(await searchParams);
  // The day's reads start with the filter's, not after it: only the strips below need the filter first.
  const filtered = getFilter(searchParams, true);
  const [data, filter, leftover, jar, due, countdowns] = await Promise.all([
    getDay(today),
    filtered,
    Promise.all([getReadRepo(), getTimeZone(), filtered]).then(([repo, timeZone, filter]) => loadLeftover(repo, today, timeZone, filter)),
    cookies(),
    Promise.all([getReadRepo(), getNow(), filtered]).then(([repo, now, filter]) => loadDueSoon(repo, today, now, filter)),
    getCountdowns(),
  ]);
  return (
    <TagColorsProvider value={data.tagColors}>
      <DayView
        data={filterDay(data, filter)}
        filter={filter}
        leftover={leftover}
        dueSoon={due}
        countdowns={countdowns ? stripOf(narrowUpcoming(countdowns.upcoming, filter)) : null}
        mode={mode}
        focus={readFocus(jar.get(FOCUS_COOKIE)?.value)}
        tour={readTour(jar.get(TOUR_COOKIE)?.value, data.firstDay)}
        detail={<DetailPanel itemId={itemId} />}
      />
    </TagColorsProvider>
  );
}
