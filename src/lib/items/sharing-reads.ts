import type { ItemsRepo } from "./repo";

/**
 * `repo` with `listAreas` and `listSeries` each read once, however often they are asked; every other call goes
 * straight through. For one request's render only (`getReadRepo`): the side panel and the page both need the
 * areas and the series, and nothing in a render changes them.
 */
export function sharingReads(repo: ItemsRepo): ItemsRepo {
  let areas: ReturnType<ItemsRepo["listAreas"]> | undefined;
  let series: ReturnType<ItemsRepo["listSeries"]> | undefined;
  return Object.assign(Object.create(repo) as ItemsRepo, {
    listAreas: () => (areas ??= repo.listAreas()),
    listSeries: () => (series ??= repo.listSeries()),
  });
}
