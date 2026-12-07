"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Area, LocalDate } from "@/domain/item";
import { ClassField } from "@/features/coursework/class-field";
import { ClassPageView } from "@/features/coursework/class-page-view";
import { addClassStep, classFieldFor, linkToClass, loadClassPage, setExam, unlinkFromClass, type ClassField as Field, type ClassPage } from "@/features/coursework/commands";
import { countdownPins } from "@/features/coursework/pins";
import { memoryCountdownStore } from "@/features/countdowns/store";
import { setDone } from "@/features/today/commands";
import { addClass, saveTerm } from "@/features/timetable/commands";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import { fakeTimetableRepo } from "@/lib/timetable/fake";

const TZ = "UTC";
const NOW = new Date("2026-12-07T08:00:00Z");

/**
 * A class page and the detail panel's Class chip over in-memory items and a fake timetable; nothing is saved.
 * Today is fixed at Monday 7 December 2026, 08:00 UTC. `?empty` shows a class with no coursework.
 */
export function CourseworkHarness({ empty }: { empty: boolean }) {
  const world = useMemo(() => {
    const areas: Area[] = [{ ...area("Study"), color: "moss" }];
    const items = fakeRepo([], areas);
    const tt = fakeTimetableRepo();
    const store = memoryCountdownStore(items.repo);
    const loose = makeItem({ title: "Read chapter 4", type: "task", dueOn: "2026-12-14" as LocalDate });
    items.items.push(loose);
    return { items, tt, store, areas, loose, ready: setUp(items, tt, areas, empty) };
  }, [empty]);
  const [page, setPage] = useState<ClassPage | null>(null);
  const [field, setField] = useState<Field | null>(null);

  const read = useCallback(async () => {
    await world.ready;
    const classId = world.tt.box.row!.classes[0]!.id;
    return [await loadClassPage(world.items.repo, world.tt.repo, classId, NOW, TZ), await classFieldFor(world.items.repo, world.tt.repo, world.loose.id, TZ)] as const;
  }, [world]);
  const show = useCallback(([p, f]: readonly [ClassPage | null, Field | null]) => {
    setPage(p);
    setField(f);
  }, []);
  const reload = useCallback(async () => show(await read()), [read, show]);
  useEffect(() => {
    void read().then(show);
  }, [read, show]);

  const { repo } = world.items;
  const tt = world.tt.repo;
  const pins = countdownPins(world.store, repo, NOW, TZ);
  const after = async <R,>(result: R) => {
    await reload();
    return result;
  };
  if (!page) return null;
  return (
    <>
      <div className="border-b border-rule-soft bg-paper-2 px-4 py-2 text-[13px] text-ink-2 rail:px-9">Coursework harness, in memory, times in UTC</div>
      <ClassPageView
        page={page}
        actions={{
          unlink: (key) => unlinkFromClass(repo, tt, key, TZ).then(after),
          addStep: (classId, text) => addClassStep(repo, tt, classId, text, NOW, TZ).then(after),
          setDone: (key, done) => setDone(repo, key, done, TZ).then(after),
        }}
      />
      {field && (
        <section aria-label="Class chip" className="mx-auto max-w-[880px] border-t border-rule-soft px-4 py-6 rail:px-9">
          <p className="text-[13px] text-ink-2">The detail panel&apos;s chip, for &ldquo;{world.loose.title}&rdquo; (due 14 December):</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <ClassField
              itemKey={world.loose.id}
              field={field}
              actions={{
                link: (key, classId) => linkToClass(repo, tt, key, classId, TZ).then(after),
                unlink: (key) => unlinkFromClass(repo, tt, key, TZ).then(after),
                setExam: (key, exam) => setExam(repo, tt, pins, key, exam, TZ).then(after),
              }}
            />
          </div>
        </section>
      )}
    </>
  );
}

async function setUp(items: ReturnType<typeof fakeRepo>, tt: ReturnType<typeof fakeTimetableRepo>, areas: Area[], empty: boolean) {
  await saveTerm(items.repo, tt.repo, { start: "2026-12-07", end: "2027-02-26" }, TZ);
  await addClass(items.repo, tt.repo, { name: "Organic chemistry", days: ["MO", "TH"], start: 600, length: 90, room: "Lab 2", areaId: areas[0]!.id }, TZ);
  await addClass(items.repo, tt.repo, { name: "History", days: ["TU"], start: 780, length: 60, room: "", areaId: null }, TZ);
  if (empty) return;
  const classId = tt.box.row!.classes[0]!.id;
  const add = async (over: Parameters<typeof makeItem>[0], exam = false) => {
    const item = makeItem({ type: "task", ...over });
    items.items.push(item);
    await linkToClass(items.repo, tt.repo, item.id, classId, TZ);
    if (exam) await setExam(items.repo, tt.repo, { pin: async () => ({ ok: true }), unpin: async () => ({ ok: true }) }, item.id, true, TZ);
  };
  await add({ title: "Midterm", dueOn: "2026-12-17" as LocalDate }, true);
  await add({ title: "Lab report: titration", dueOn: "2026-12-10" as LocalDate });
  await add({ title: "Problem set 5" });
  await add({ title: "Problem set 4", status: "done", completedAt: new Date("2026-12-04T15:00:00Z") });
  await add({ title: "Lecture notes, week 9", type: "note" });
}
