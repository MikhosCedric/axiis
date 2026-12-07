import { devHarnessEnabled } from "@/lib/dev-harness";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CountdownsHarness } from "./harness";

export const metadata: Metadata = { title: "Countdowns harness" };

/** Dev only: the Today strip and the Countdowns page over in-memory fixtures. `?at=2026-12-07` pins today; `?empty` pins nothing. */
export default async function CountdownsHarnessPage({ searchParams }: PageProps<"/dev/countdowns">) {
  if (!devHarnessEnabled()) notFound();
  const query = await searchParams;
  const at = typeof query.at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.at) ? query.at : "2026-12-07";
  return <CountdownsHarness at={at} empty={query.empty !== undefined} />;
}
