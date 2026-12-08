import type { Metadata } from "next";
import { CalendarBar } from "@/components/shell/calendar-bar";
import { getTodayDate } from "@/features/day/server";
import { getFilter } from "@/features/filter/server";
import { jan1, parseYear, yearOf } from "@/features/year/model";
import { getYear } from "@/features/year/server";
import { YearView } from "@/features/year/year-view";

/** The year the address names (`?y=2027`), or this year for none or one Axiis does not plan in. */
async function yearIn(searchParams: PageProps<"/year">["searchParams"]): Promise<number> {
  return parseYear((await searchParams).y) ?? yearOf(await getTodayDate());
}

export async function generateMetadata({ searchParams }: PageProps<"/year">): Promise<Metadata> {
  return { title: String(await yearIn(searchParams)) };
}

export default async function YearPage({ searchParams }: PageProps<"/year">) {
  const year = await yearIn(searchParams);
  // The year's reads start beside the filter's, not after it.
  const filtered = getFilter(searchParams, false);
  const [data, filter] = await Promise.all([getYear(year, filtered), filtered]);
  return <YearView data={data} filter={filter} nav={<CalendarBar span="year" date={jan1(year)} today={data.today} titleId="year-h" />} />;
}
