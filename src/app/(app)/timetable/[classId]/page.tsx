import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { ClassPageView } from "@/features/coursework/class-page-view";
import { getClassPage } from "@/features/coursework/server";
import { readDayQuery } from "@/features/day/nav";
import { DetailPanel } from "@/features/detail/detail-panel";
import { TIMETABLE_PATH } from "@/features/timetable/model";

const load = cache((id: string) => getClassPage(id));

export async function generateMetadata({ params }: PageProps<"/timetable/[classId]">): Promise<Metadata> {
  const page = await load((await params).classId);
  return { title: page ? page.cls.name : "Timetable" };
}

export default async function ClassPageRoute({ params, searchParams }: PageProps<"/timetable/[classId]">) {
  const [{ classId }, query] = await Promise.all([params, searchParams]);
  const page = await load(classId);
  if (!page) {
    return (
      <div className="mx-auto max-w-[760px] px-4 pt-8 rail:px-9">
        <h1 className="headline">Timetable</h1>
        <p className="mt-4 text-ink-2">That class is not on your timetable any more.</p>
        <Link href={TIMETABLE_PATH} className="mt-3 inline-block rounded-md font-medium underline decoration-accent underline-offset-3">
          Back to the timetable
        </Link>
      </div>
    );
  }
  return <ClassPageView key={page.cls.id} page={page} detail={<DetailPanel itemId={readDayQuery(query).itemId} />} />;
}
