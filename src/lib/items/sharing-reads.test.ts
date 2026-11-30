import { describe, expect, it, vi } from "vitest";
import type { DayRange, LocalDate } from "@/domain/item";
import { fakeRepo } from "@/features/today/test-support";
import { sharingReads } from "./sharing-reads";

describe("sharingReads", () => {
  it("reads the areas and the series once however often they are asked, and passes every other call through", async () => {
    const { repo } = fakeRepo();
    const areas = vi.spyOn(repo, "listAreas");
    const series = vi.spyOn(repo, "listSeries");
    const forDay = vi.spyOn(repo, "listForDay");
    const shared = sharingReads(repo);

    const [a, b] = await Promise.all([shared.listAreas(), shared.listAreas()]);
    await shared.listSeries();
    await shared.listSeries();
    const range: DayRange = { date: "2026-10-06" as LocalDate, from: new Date(0), to: new Date(1) };
    await shared.listForDay(range);
    await shared.listForDay(range);

    expect(a).toBe(b);
    expect(areas).toHaveBeenCalledTimes(1);
    expect(series).toHaveBeenCalledTimes(1);
    expect(forDay).toHaveBeenCalledTimes(2);
  });

  it("keeps each repo's reads to itself", async () => {
    const { repo } = fakeRepo();
    const areas = vi.spyOn(repo, "listAreas");
    await sharingReads(repo).listAreas();
    await sharingReads(repo).listAreas();
    expect(areas).toHaveBeenCalledTimes(2);
  });
});
