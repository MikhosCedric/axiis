import type { Metadata } from "next";
import { parseQuery, searchPage } from "@/features/notes/commands";
import { readSearchPages, SEARCH_PAGE_PARAM } from "@/features/notes/model";
import { SearchView } from "@/features/notes/search-view";
import { getClock, getTimeZone } from "@/features/day/server";
import { getItemsRepo } from "@/lib/items";
import { getNotesRepo } from "@/lib/notes";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const params = await searchParams;
  const query = parseQuery(params.q);
  const pages = readSearchPages(params[SEARCH_PAGE_PARAM]);
  const { rows, more } = query
    ? await Promise.all([getNotesRepo(), getItemsRepo(), getTimeZone(), getClock()]).then(([notes, items, timeZone, clock]) => searchPage(notes, items, query, pages, timeZone, clock))
    : { rows: [], more: false };
  return <SearchView query={query ?? ""} rows={rows} more={more} pages={pages} />;
}
