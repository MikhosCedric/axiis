import type { Metadata } from "next";
import { weekCalendar } from "@/features/calendar/load";
import { readDayQuery } from "@/features/day/nav";
import { getTodayDate } from "@/features/day/server";
import { DetailPanel } from "@/features/detail/detail-panel";
import { weekOf, weekTitle } from "@/features/week/model";
import { getWeek } from "@/features/week/server";
import { WeekView } from "@/features/week/week-view";
import { filterWeek } from "@/features/filter/apply";
import { getFilter } from "@/features/filter/server";
import { TagColorsProvider } from "@/features/tags/tag-colors";
import { getReadRepo } from "@/lib/items";
import { getLeftover } from "@/features/day/leftover-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: weekTitle(weekOf(await getTodayDate())) };
}

export default async function ThisWeekPage({ searchParams }: PageProps<"/week">) {
  const today = await getTodayDate();
  const { itemId } = readDayQuery(await searchParams);
  // The left-over read runs beside the week's, not after it.
  const filtered = getFilter(searchParams, true);
  const [data, filter, repo, leftover] = await Promise.all([getWeek(today), filtered, getReadRepo(), filtered.then((f) => getLeftover(today, f))]);
  const calendar = await weekCalendar(repo, filterWeek(data, filter));
  return (
    <TagColorsProvider value={data.tagColors}>
      <WeekView calendar={calendar} days={data.days} from={today} weekFull={data.weekFull} leftover={leftover} filter={filter} detail={<DetailPanel itemId={itemId} />} />
    </TagColorsProvider>
  );
}
