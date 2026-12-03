import { cookies } from "next/headers";
import { cache } from "react";
import { HIDDEN_AREAS_COOKIE, readHiddenAreas } from "@/components/shell/cookies";
import { getReadRepo } from "@/lib/items";
import { checkTag, readFilter, type ViewFilter } from "./model";

/** The user's live areas, archived ones apart, read once per request: the rail reads them too, so a page's filter costs no read of its own. */
export const getAreaSets = cache(async () => (await getReadRepo()).listAreaSets());

/** The areas that are not archived: the side panel's, the pickers' and the filters'. */
export const getAreas = cache(async () => (await getAreaSets()).active);

/** The ids of archived areas, whose items every view leaves out. */
export const getArchivedAreaIds = cache(async () => ((await getAreaSets()).archived ?? []).map((a) => a.id as string));

/** The user's tag names, read once per request and only when a page is filtered by a tag. */
const getTagNames = cache(async () => (await getReadRepo()).listTagNames());

/** The areas unticked in the side panel on this device, read once per request. Every view's filter carries them. */
export const getHiddenAreas = cache(async () => readHiddenAreas((await cookies()).get(HIDDEN_AREAS_COOKIE)?.value));

/** The filter a page's query names, with the areas hidden in the side panel, checked against the user's areas and, for a tag, their tags. */
export async function getFilter(query: Promise<Record<string, string | string[] | undefined>>, tags: boolean): Promise<ViewFilter> {
  const [q, areas, hidden, archived] = await Promise.all([query, getAreas(), getHiddenAreas(), getArchivedAreaIds()]);
  const filter = readFilter(q, areas, { tags, hidden, archived });
  return filter.tag ? checkTag(filter, await getTagNames()) : filter;
}
