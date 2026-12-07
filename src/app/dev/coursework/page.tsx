import { devHarnessEnabled } from "@/lib/dev-harness";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseworkHarness } from "./harness";

export const metadata: Metadata = { title: "Coursework harness" };

/** Dev only: a class page and the Class chip over in-memory items, for checking them without a session. */
export default async function CourseworkHarnessPage({ searchParams }: PageProps<"/dev/coursework">) {
  if (!devHarnessEnabled()) notFound();
  const query = await searchParams;
  return <CourseworkHarness empty={"empty" in query} />;
}
