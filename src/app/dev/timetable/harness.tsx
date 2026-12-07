"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Area, LocalDate } from "@/domain/item";
import { addClass, loadTimetable, removeClass, saveBreaks, saveTerm, suggestedTerm, updateClass } from "@/features/timetable/commands";
import type { TimetableView } from "@/features/timetable/model";
import { TimetableScreen } from "@/features/timetable/timetable-view";
import { area, fakeRepo } from "@/features/today/test-support";
import { fakeTimetableRepo } from "@/lib/timetable/fake";

const TZ = "UTC";

/** The page over in-memory items and a fake timetable table; nothing is saved. Today is fixed at 7 December 2026. */
export function TimetableHarness() {
  const world = useMemo(() => {
    const areas: Area[] = [{ ...area("Work"), color: "slate" }, { ...area("Home"), color: "ochre" }];
    return { items: fakeRepo([], areas), tt: fakeTimetableRepo(), areas };
  }, []);
  const [view, setView] = useState<TimetableView | null>(null);
  const [ready, setReady] = useState(false);
  const today = "2026-12-07" as LocalDate;

  const reload = useCallback(async () => {
    setView(await loadTimetable(world.items.repo, world.tt.repo, TZ));
    setReady(true);
  }, [world]);
  useEffect(() => {
    void loadTimetable(world.items.repo, world.tt.repo, TZ).then((next) => {
      setView(next);
      setReady(true);
    });
  }, [world]);

  const { repo } = world.items;
  const { repo: tt } = world.tt;
  if (!ready) return null;
  return (
    <>
      <div className="border-b border-rule-soft bg-paper-2 px-4 py-2 text-[13px] text-ink-2 rail:px-9">Timetable harness, in memory, times in UTC</div>
      <TimetableScreen
        view={view}
        areas={world.areas.map((a) => ({ id: a.id, name: a.name, color: a.color }))}
        today={today}
        suggested={suggestedTerm(today)}
        onSaved={() => void reload()}
        actions={{
          saveTerm: (term) => saveTerm(repo, tt, term, TZ),
          saveBreaks: (breaks) => saveBreaks(repo, tt, breaks, TZ),
          addClass: (input) => addClass(repo, tt, input, TZ),
          updateClass: (id, input) => updateClass(repo, tt, id, input, TZ),
          removeClass: (id) => removeClass(repo, tt, id),
        }}
      />
    </>
  );
}
