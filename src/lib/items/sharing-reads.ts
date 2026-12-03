import type { ItemsRepo } from "./repo";

/**
 * `repo` with the areas (`listAreaSets`, `listAreas`) and `listSeries` each read once, however often they are asked; every other call goes
 * straight through. For one request's render only (`getReadRepo`): the side panel and the page both need the
 * areas and the series, and nothing in a render changes them.
 */
export function sharingReads(repo: ItemsRepo): ItemsRepo {
  let sets: ReturnType<ItemsRepo["listAreaSets"]> | undefined;
  let areas: ReturnType<ItemsRepo["listAreas"]> | undefined;
  let series: ReturnType<ItemsRepo["listSeries"]> | undefined;
  const listAreaSets = () => (sets ??= repo.listAreaSets());
  return Object.assign(Object.create(repo) as ItemsRepo, {
    listAreaSets,
    listAreas: () => (areas ??= listAreaSets().then((s) => s.active)),
    listSeries: () => (series ??= repo.listSeries()),
  });
}
