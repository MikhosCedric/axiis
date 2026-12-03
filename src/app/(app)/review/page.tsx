import type { Metadata } from "next";
import { getNow, getTimeZone, getWeekStart } from "@/features/day/server";
import { loadReview, reviewContext } from "@/features/review/commands";
import { planChoices, readStep } from "@/features/review/model";
import { ReviewView } from "@/features/review/review-view";
import { getReadRepo } from "@/lib/items";

export const metadata: Metadata = { title: "Weekly review" };

/** The weekly review, one step per screen. The step lives in the address (`?step=`), so a refresh or Back keeps it. */
export default async function ReviewPage({ searchParams }: PageProps<"/review">) {
  const step = readStep((await searchParams).step);
  const [repo, now, timeZone, startsOn] = await Promise.all([getReadRepo(), getNow(), getTimeZone(), getWeekStart()]);
  const ctx = reviewContext(now, timeZone, startsOn);
  const data = await loadReview(repo, step, ctx);
  return <ReviewView data={data} today={ctx.today} thisWeek={ctx.thisWeek} nextWeek={ctx.nextWeek} choices={planChoices(ctx.today, ctx.nextWeek)} />;
}
