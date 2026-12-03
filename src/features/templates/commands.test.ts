import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import { TEMPLATE_LINES_MAX, TEMPLATES_PER_USER, type TemplateId } from "@/domain/template";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import { QUOTA_MESSAGE, RATE_MESSAGE } from "@/lib/quota";
import { fakeTemplatesRepo } from "@/lib/templates/fake";
import { deleteTemplate, insertTemplate, renameTemplate, saveTemplate } from "./commands";

const TZ = "UTC";
const d = (s: string) => s as LocalDate;

function packing() {
  const work = area("Work");
  const list = makeItem({ type: "checklist", title: "Packing", areaId: work.id, schedule: { kind: "day", on: d("2030-03-11") } });
  const lines = [
    makeItem({ title: "Passport", parentId: list.id, position: 0, status: "done" }),
    makeItem({ title: "Old ticket", parentId: list.id, position: 1, status: "dropped" }),
    makeItem({ title: "Adapter", parentId: list.id, position: 2 }),
  ];
  const items = fakeRepo([list, ...lines], [work]);
  items.tag(list.id, "travel");
  return { items, list, work };
}

describe("saveTemplate", () => {
  it("keeps a checklist's title, type, area, tags and open and done lines in order, and names it after the item", async () => {
    const { items, list, work } = packing();
    const templates = fakeTemplatesRepo();
    const saved = await saveTemplate(items.repo, templates.repo, list.id, TZ);
    expect(saved).toMatchObject({ ok: true, name: "Packing" });
    expect(templates.rows).toHaveLength(1);
    expect(templates.rows[0]).toMatchObject({
      kind: "checklist",
      payload: { title: "Packing", type: "checklist", areaId: work.id, tags: ["travel"], lines: [{ title: "Passport" }, { title: "Adapter" }] },
    });
  });

  it("keeps a task with subtasks, and refuses a task with none, a subtask, an event and a note", async () => {
    const task = makeItem({ title: "Launch" });
    const sub = makeItem({ title: "Write notes", parentId: task.id });
    const bare = makeItem({ title: "Alone" });
    const event = makeItem({ type: "event", title: "Standup" });
    const note = makeItem({ type: "note", title: "Ideas" });
    const items = fakeRepo([task, sub, bare, event, note]);
    const templates = fakeTemplatesRepo();
    expect(await saveTemplate(items.repo, templates.repo, task.id, TZ)).toMatchObject({ ok: true });
    expect(templates.rows[0].payload).toMatchObject({ type: "task", lines: [{ title: "Write notes" }] });
    expect(await saveTemplate(items.repo, templates.repo, bare.id, TZ)).toEqual({ ok: false, error: expect.stringMatching(/subtask first/) });
    for (const other of [sub, event, note]) {
      expect(await saveTemplate(items.repo, templates.repo, other.id, TZ)).toEqual({ ok: false, error: expect.stringMatching(/Only a checklist/) });
    }
    expect(templates.rows).toHaveLength(1);
  });

  it("keeps one time a repeating checklist happens from its series' lines", async () => {
    const series = makeItem({
      type: "checklist",
      title: "Weekly shop",
      schedule: { kind: "day", on: d("2030-03-11") },
      recurrence: { kind: "series", rule: { freq: "weekly", interval: 1, byDay: ["MO"], end: { kind: "never" } } },
    });
    const items = fakeRepo([series, makeItem({ title: "Milk", parentId: series.id })]);
    const templates = fakeTemplatesRepo();
    expect(await saveTemplate(items.repo, templates.repo, occurrenceKey(series.id, d("2030-03-18")), TZ)).toMatchObject({ ok: true });
    expect(templates.rows[0].payload.lines).toEqual([{ title: "Milk" }]);
  });

  it(`refuses more than ${TEMPLATE_LINES_MAX} lines, and a ${TEMPLATES_PER_USER + 1}st template`, async () => {
    const list = makeItem({ type: "checklist", title: "Long" });
    const lines = Array.from({ length: TEMPLATE_LINES_MAX + 1 }, (_, i) => makeItem({ title: `L${i}`, parentId: list.id, position: i }));
    const templates = fakeTemplatesRepo();
    expect(await saveTemplate(fakeRepo([list, ...lines]).repo, templates.repo, list.id, TZ)).toEqual({ ok: false, error: expect.stringMatching(/up to 50 lines/) });

    const short = makeItem({ type: "checklist", title: "Short" });
    const items = fakeRepo([short]);
    for (let i = 0; i < TEMPLATES_PER_USER; i++) await templates.repo.create({ name: `t${i}`, kind: "task", payload: { title: "t", type: "task", areaId: null, tags: [], lines: [] } });
    expect(await saveTemplate(items.repo, templates.repo, short.id, TZ)).toEqual({ ok: false, error: expect.stringMatching(/Delete one in Settings/) });
  });

  it("says templates are not ready when the table is missing, and refuses an unknown item", async () => {
    const { items, list } = packing();
    const missing = fakeTemplatesRepo({ missing: true });
    expect(await saveTemplate(items.repo, missing.repo, list.id, TZ)).toEqual({ ok: false, error: expect.stringMatching(/not ready/) });
    expect(await saveTemplate(items.repo, fakeTemplatesRepo().repo, "nope", TZ)).toEqual({ ok: false, error: expect.stringMatching(/not here/) });
  });
});

describe("insertTemplate", () => {
  async function saved() {
    const { items, list, work } = packing();
    const templates = fakeTemplatesRepo();
    const made = await saveTemplate(items.repo, templates.repo, list.id, TZ);
    if (!made.ok) throw new Error(made.error);
    return { items, templates, list, work, id: made.id };
  }

  it("makes a fresh, open copy with new ids, its area and tags, and no day", async () => {
    const { items, templates, list, work, id } = await saved();
    const result = await insertTemplate(items.repo, templates.repo, id, null);
    expect(result).toMatchObject({ ok: true, title: "Packing", lines: 2, on: null });
    if (!result.ok) return;
    expect(result.id).not.toBe(list.id);
    const copy = await items.repo.get(result.id);
    expect(copy).toMatchObject({ type: "checklist", title: "Packing", status: "open", areaId: work.id, schedule: { kind: "unscheduled" } });
    const lines = await items.repo.listChildren(result.id);
    expect(lines.map((l) => [l.title, l.status])).toEqual([
      ["Passport", "open"],
      ["Adapter", "open"],
    ]);
    expect((await items.repo.tagsForItems([result.id]))[result.id]?.map((t) => t.name)).toEqual(["travel"]);
    // The source is untouched.
    expect((await items.repo.listChildren(list.id)).map((l) => l.title)).toEqual(["Passport", "Old ticket", "Adapter"]);
  });

  it("plans the copy for the day a Day page shows", async () => {
    const { items, templates, id } = await saved();
    const result = await insertTemplate(items.repo, templates.repo, id, d("2030-03-14"));
    if (!result.ok) throw new Error(result.error);
    expect((await items.repo.get(result.id))?.schedule).toEqual({ kind: "day", on: "2030-03-14" });
    // Lines stay under it, with no day of their own.
    expect((await items.repo.listChildren(result.id)).every((l) => l.schedule.kind === "unscheduled")).toBe(true);
  });

  it("leaves out an area that has been deleted since", async () => {
    const { templates, id } = await saved();
    const items = fakeRepo([]);
    const result = await insertTemplate(items.repo, templates.repo, id, null);
    if (!result.ok) throw new Error(result.error);
    expect((await items.repo.get(result.id))?.areaId).toBeNull();
  });

  it("puts a part-made copy away and says why when the database refuses a line (quota or rate)", async () => {
    for (const [code, message] of [
      ["54000", QUOTA_MESSAGE],
      ["54R01", RATE_MESSAGE],
    ] as const) {
      const { items, templates, id } = await saved();
      const create = items.repo.create.bind(items.repo);
      let n = 0;
      items.repo.create = async (input) => {
        if (++n === 3) throw Object.assign(new Error("refused"), { code });
        return create(input);
      };
      const before = items.items.length;
      expect(await insertTemplate(items.repo, templates.repo, id, null)).toEqual({ ok: false, error: message });
      expect(items.items).toHaveLength(before);
      expect((await items.repo.listDeleted()).map((x) => x.item.title)).toEqual(["Packing"]);
    }
  });

  it("refuses a template whose payload does not parse, one that is gone, and a missing table", async () => {
    const { items, templates, id } = await saved();
    (templates.rows[0].payload as { lines: unknown }).lines = "not a list";
    expect(await insertTemplate(items.repo, templates.repo, id, null)).toEqual({ ok: false, error: expect.stringMatching(/could not be read/) });
    expect(await insertTemplate(items.repo, templates.repo, "00000000-0000-4000-b000-000000000999", null)).toEqual({ ok: false, error: expect.stringMatching(/not here/) });
    expect(await insertTemplate(items.repo, templates.repo, "x", null)).toEqual({ ok: false, error: expect.stringMatching(/not here/) });
    expect(await insertTemplate(items.repo, fakeTemplatesRepo({ missing: true }).repo, id, null)).toEqual({ ok: false, error: expect.stringMatching(/not ready/) });
  });
});

describe("renameTemplate and deleteTemplate", () => {
  it("renames with a trimmed name of 1 to 80 characters, and deletes for good", async () => {
    const templates = fakeTemplatesRepo();
    const made = await templates.repo.create({ name: "Packing", kind: "checklist", payload: { title: "Packing", type: "checklist", areaId: null, tags: [], lines: [] } });
    expect(await renameTemplate(templates.repo, made.id, "  Trip  ")).toEqual({ ok: true });
    expect(templates.rows[0].name).toBe("Trip");
    expect(await renameTemplate(templates.repo, made.id, "   ")).toEqual({ ok: false, error: expect.stringMatching(/needs a name/) });
    expect(await renameTemplate(templates.repo, made.id, "x".repeat(81))).toMatchObject({ ok: false });
    expect(await deleteTemplate(templates.repo, made.id)).toEqual({ ok: true });
    expect(templates.rows).toHaveLength(0);
    expect(await deleteTemplate(templates.repo, made.id as TemplateId)).toEqual({ ok: true });
    expect(await deleteTemplate(fakeTemplatesRepo({ missing: true }).repo, made.id)).toEqual({ ok: false, error: expect.stringMatching(/not ready/) });
  });
});
