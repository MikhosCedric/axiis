import type { Metadata } from "next";
import { unarchiveAreaAction } from "@/features/account/actions";
import { loadArchived } from "@/features/account/archived";
import { ArchivedView } from "@/features/account/archived-view";
import { getItemsRepo } from "@/lib/items";

export const metadata: Metadata = { title: "Archived" };

export default async function ArchivedPage() {
  const data = await loadArchived(await getItemsRepo());
  return <ArchivedView data={data} unarchive={unarchiveAreaAction} />;
}
