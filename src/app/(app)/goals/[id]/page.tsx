import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { readDayQuery } from "@/features/day/nav";
import { DetailPanel } from "@/features/detail/detail-panel";
import { GoalPageView } from "@/features/goals/goal-page-view";
import { GOALS_PATH } from "@/features/goals/model";
import { getGoalPage } from "@/features/goals/server";

const load = cache((id: string) => getGoalPage(id));

export async function generateMetadata({ params }: PageProps<"/goals/[id]">): Promise<Metadata> {
  const page = await load((await params).id);
  return { title: page ? page.goal.title : "Goals" };
}

export default async function GoalPageRoute({ params, searchParams }: PageProps<"/goals/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const page = await load(id);
  if (!page) {
    return (
      <div className="mx-auto max-w-[760px] px-4 pt-8 rail:px-9">
        <h1 className="headline">Goals</h1>
        <p className="mt-4 text-ink-2">That goal is not here any more.</p>
        <Link href={GOALS_PATH} className="mt-3 inline-block rounded-md font-medium underline decoration-accent underline-offset-3">
          Back to goals
        </Link>
      </div>
    );
  }
  return <GoalPageView key={page.goal.id} page={page} detail={<DetailPanel itemId={readDayQuery(query).itemId} />} />;
}
