import type { Metadata } from "next";
import { getAreas } from "@/features/filter/server";
import { GoalsView } from "@/features/goals/goals-view";
import { getGoals } from "@/features/goals/server";

export const metadata: Metadata = { title: "Goals" };

export default async function GoalsPage() {
  const [data, areas] = await Promise.all([getGoals(), getAreas()]);
  if (!data) {
    return (
      <div className="mx-auto max-w-[760px] px-4 pt-8 rail:px-9">
        <h1 className="headline">Goals</h1>
        <p className="mt-4 max-w-[56ch] text-ink-2">Goals are not ready on this account yet. Everything else works as before. Try again later.</p>
      </div>
    );
  }
  return <GoalsView data={data} areas={areas} />;
}
