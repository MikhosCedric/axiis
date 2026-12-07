import { devHarnessEnabled } from "@/lib/dev-harness";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TimetableHarness } from "./harness";

export const metadata: Metadata = { title: "Timetable harness" };

/** Dev only: the timetable page over in-memory items, for checking it without a session. */
export default function TimetableHarnessPage() {
  if (!devHarnessEnabled()) notFound();
  return <TimetableHarness />;
}
