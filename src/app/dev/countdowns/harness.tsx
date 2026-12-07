"use client";

import { useEffect, useMemo, useState } from "react";
import type { Area, AreaId, Item, ItemId, LocalDate } from "@/domain/item";
import { loadCountdowns, type CountdownsData } from "@/features/countdowns/commands";
import { CountdownsView } from "@/features/countdowns/countdowns-view";
import { stripOf } from "@/features/countdowns/model";
import { memoryCountdownStore } from "@/features/countdowns/store";
import { CountdownsStrip } from "@/features/countdowns/strip";
import { pinCountdown, unpinCountdown } from "@/features/countdowns/commands";
import { fakeRepo, makeItem } from "@/features/today/test-support";

const TZ = "UTC";
const id = (n: number) => `f4000000-0000-4000-8000-${String(n).padStart(12, "0")}` as ItemId;
const area = (n: number) => `f4000000-0000-4000-9000-${String(n).padStart(12, "0")}` as AreaId;
const d = (s: string) => s as LocalDate;

const AREAS: Area[] = [
  { id: area(1), name: "Study", position: 0, color: "indigo" },
  { id: area(2), name: "Home", position: 1, color: "moss" },
];

function fixtures(): Item[] {
  return [
    makeItem({ id: id(1), type: "event", title: "Chemistry exam", areaId: area(1), schedule: { kind: "timed", start: new Date("2026-12-22T09:00:00Z"), end: new Date("2026-12-22T11:00:00Z") } }),
    makeItem({ id: id(2), title: "Hand in the essay", areaId: area(1), dueOn: d("2026-12-10") }),
    makeItem({ id: id(3), title: "Flight to Cebu", areaId: area(2), schedule: { kind: "day", on: d("2026-12-26") } }),
    makeItem({ id: id(4), title: "Renew the passport", dueOn: d("2026-12-08") }),
    makeItem({ id: id(5), title: "Dentist", dueOn: d("2026-12-07") }),
    makeItem({ id: id(6), title: "Old deadline", dueOn: d("2026-12-01") }),
    makeItem({ id: id(7), title: "An unpinned task", dueOn: d("2027-01-15") }),
  ];
}

/**
 * The strip and the page over in-memory items. `?at=2026-12-07` is today; `?empty` pins nothing. The older pin is
 * added past its day on purpose, to show where a passed countdown waits.
 */
export function CountdownsHarness({ at, empty }: { at: string; empty: boolean }) {
  const now = useMemo(() => new Date(`${at}T10:00:00Z`), [at]);
  const store = useMemo(() => {
    const { repo } = fakeRepo(fixtures(), AREAS);
    const s = memoryCountdownStore(repo);
    return { repo, s };
  }, []);
  const [data, setData] = useState<CountdownsData | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      if (version === 0 && !empty) {
        for (const n of [1, 2, 3, 4, 5]) await store.s.setPinned(id(n), true, new Date(`2026-11-0${n}T09:00:00Z`));
        await store.s.setPinned(id(6), true, new Date("2026-11-20T09:00:00Z"));
      }
      const next = await loadCountdowns(store.s, store.repo, now, TZ);
      if (live) setData(next);
    })();
    return () => {
      live = false;
    };
  }, [store, version, now, empty]);

  if (!data) return null;
  const strip = stripOf(data.upcoming);
  return (
    <div className="mx-auto max-w-[27rem] px-4 pt-6">
      {strip && <CountdownsStrip data={strip} onSelect={() => undefined} />}
      <hr className="my-8 border-rule-soft" />
      <CountdownsView
        data={data}
        set={async (key, pinned) => {
          const result = pinned ? await pinCountdown(store.s, store.repo, key, now, TZ) : await unpinCountdown(store.s, key);
          if (result.ok) setVersion((v) => v + 1);
          return result;
        }}
      />
    </div>
  );
}
