import type { Metadata } from "next";
import { readDayQuery } from "@/features/day/nav";
import { getNow, getTimeZone } from "@/features/day/server";
import { DetailPanel } from "@/features/detail/detail-panel";
import { loadCountdowns } from "@/features/countdowns/commands";
import { CountdownsView } from "@/features/countdowns/countdowns-view";
import { getCountdownStore } from "@/features/countdowns/server";
import { getReadRepo } from "@/lib/items";

export const metadata: Metadata = { title: "Countdowns" };

export default async function CountdownsPage({ searchParams }: PageProps<"/countdowns">) {
  const { itemId } = readDayQuery(await searchParams);
  const data = await Promise.all([getCountdownStore(), getReadRepo(), getNow(), getTimeZone()]).then(([store, repo, now, tz]) => loadCountdowns(store, repo, now, tz));
  return <CountdownsView data={data} detail={<DetailPanel itemId={itemId} />} />;
}
