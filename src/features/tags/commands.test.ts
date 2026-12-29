import { describe, expect, it } from "vitest";
import { QUOTA_MESSAGE } from "@/lib/quota";
import type { Item, LocalDate } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import { TAGS_PER_ITEM, TAGS_PER_USER } from "@/domain/tag";
import { setDone } from "@/features/today/commands";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import { addTag, deleteTag, loadTagged, loadTagIndex, mergeTags, previewMerge, removeTag, renameTag, setTagColor, tagsOfShown } from "./commands";
import { mergePrompt } from "./model";

const TZ = "UTC";
const d = (s: string) => s as LocalDate;

function world() {
  const task = makeItem({ title: "Write the brief" });
  const note = makeItem({ type: "note", title: "Garden ideas" });
  const series = makeItem({
    title: "Standup",
    schedule: { kind: "timed", start: new Date("2026-10-05T09:00:00Z"), end: new Date("2026-10-05T09:15:00Z") },
    recurrence: { kind: "series", rule: { freq: "daily", interval: 1, end: { kind: "never" } } },
  });
  const fake = fakeRepo([task, note, series], [area("Work")]);
  const namesOn = (item: Item) =>
    fake.itemTags.filter((l) => l.itemId === item.id).map((l) => fake.tags.find((t) => t.id === l.tagId)!.name);
  return { ...fake, task, note, series, namesOn, key: (on: string) => occurrenceKey(series.id, d(on)) };
}

describe("addTag", () => {
  it("makes a new tag and puts it on the item, in the case it was typed", async () => {
    const w = world();
    expect(await addTag(w.repo, w.task.id, "  #Deep   work ", TZ)).toEqual({ ok: true });
    expect(w.namesOn(w.task)).toEqual(["Deep work"]);
  });

  it("reuses a tag of the same name in any case, and adding it again changes nothing", async () => {
    const w = world();
    await addTag(w.repo, w.task.id, "Errands", TZ);
    await addTag(w.repo, w.note.id, "errands", TZ);
    await addTag(w.repo, w.note.id, "ERRANDS", TZ);
    expect(w.tags.map((t) => t.name)).toEqual(["Errands"]);
    expect(w.namesOn(w.note)).toEqual(["Errands"]);
    expect(w.calls.addTags).toHaveLength(2);
    // The limit checks read the item's tags and the tag names, never every tag's open count.
    expect(w.calls.listTags).toBe(0);
  });

  it("puts a tag on the series when given an occurrence, and an override of it too", async () => {
    const w = world();
    expect(await addTag(w.repo, w.key("2026-10-07"), "focus", TZ)).toEqual({ ok: true });
    await setDone(w.repo, w.key("2026-10-08"), true, TZ);
    const override = w.items.find((i) => i.recurrence.kind === "override")!;
    expect(await addTag(w.repo, override.id, "morning", TZ)).toEqual({ ok: true });
    expect(w.namesOn(w.series)).toEqual(["focus", "morning"]);
    expect(w.namesOn(override)).toEqual([]);
    expect(w.items.filter((i) => i.recurrence.kind === "override")).toHaveLength(1);
  });

  it("puts a tag on an override itself once its series is gone", async () => {
    const w = world();
    await setDone(w.repo, w.key("2026-10-08"), true, TZ);
    const override = w.items.find((i) => i.recurrence.kind === "override")!;
    await w.repo.softDelete(w.series.id);
    expect(await addTag(w.repo, override.id, "kept", TZ)).toEqual({ ok: true });
    expect(w.namesOn(override)).toEqual(["kept"]);
  });

  it("refuses a name with nothing in it or too long, and an item that is gone, writing nothing", async () => {
    const w = world();
    expect(await addTag(w.repo, w.task.id, " # ", TZ)).toEqual({ ok: false, error: "A tag needs 1 to 32 characters." });
    expect((await addTag(w.repo, w.task.id, "x".repeat(33), TZ)).ok).toBe(false);
    expect(await addTag(w.repo, "00000000-0000-4000-8000-0000000fffff", "a", TZ)).toEqual({ ok: false, error: "That item is not here any more." });
    expect((await addTag(w.repo, w.key("2026-10-01"), "before it starts", TZ)).ok).toBe(false);
    expect(w.calls.addTags).toEqual([]);
  });

  it("keeps an item to its limit, but an existing tag on it still counts as done", async () => {
    const w = world();
    w.tag(w.task.id, ...Array.from({ length: TAGS_PER_ITEM }, (_, i) => `t${i}`));
    expect(await addTag(w.repo, w.task.id, "one more", TZ)).toEqual({
      ok: false,
      error: `An item keeps up to ${TAGS_PER_ITEM} tags. Remove one to add another.`,
    });
    expect(await addTag(w.repo, w.task.id, "T3", TZ)).toEqual({ ok: true });
    expect(w.calls.addTags).toEqual([]);
  });

  it("keeps a user to their limit of tags, while existing ones can still go on more items", async () => {
    const w = world();
    w.tag(w.note.id, ...Array.from({ length: TAGS_PER_USER }, (_, i) => `t${i}`));
    expect((await addTag(w.repo, w.task.id, "new", TZ)).ok).toBe(false);
    expect(await addTag(w.repo, w.task.id, "t150", TZ)).toEqual({ ok: true });
    expect(w.namesOn(w.task)).toEqual(["t150"]);
  });

  it("says so when the save fails", async () => {
    const w = world();
    const repo = { ...w.repo, addTags: () => Promise.reject(new Error("down")) };
    expect(await addTag(repo, w.task.id, "x", TZ)).toEqual({ ok: false, error: "That change did not save. Try again." });
  });

  it("says the account is full when the database refuses on its quota", async () => {
    const w = world();
    const repo = { ...w.repo, addTags: () => Promise.reject(new Error("tags", { cause: { code: "54000", message: "quota exceeded" } })) };
    expect(await addTag(repo, w.task.id, "x", TZ)).toEqual({ ok: false, error: QUOTA_MESSAGE });
  });
});

describe("removeTag", () => {
  it("takes the tag off that item only, named in any case, and leaves the tag", async () => {
    const w = world();
    w.tag(w.task.id, "deep", "home");
    w.tag(w.note.id, "deep");
    expect(await removeTag(w.repo, w.task.id, "DEEP", TZ)).toEqual({ ok: true });
    expect(w.namesOn(w.task)).toEqual(["home"]);
    expect(w.namesOn(w.note)).toEqual(["deep"]);
    expect(await removeTag(w.repo, w.task.id, "deep", TZ)).toEqual({ ok: true });
  });

  it("takes a series' tag off from any occurrence", async () => {
    const w = world();
    w.tag(w.series.id, "focus");
    expect(await removeTag(w.repo, w.key("2026-10-09"), "focus", TZ)).toEqual({ ok: true });
    expect(w.namesOn(w.series)).toEqual([]);
  });
});

describe("previewMerge and mergeTags", () => {
  function merging() {
    const w = world();
    w.tag(w.task.id, "errand");
    w.tag(w.note.id, "errand", "errands");
    w.tag(w.series.id, "errands");
    const id = (name: string) => w.tags.find((t) => t.name === name)!.id;
    return { ...w, id };
  }

  it("counts every item wearing the source, then moves them all onto the target and deletes the source", async () => {
    const w = merging();
    expect(await previewMerge(w.repo, w.id("errand"), w.id("errands"))).toEqual({ ok: true, count: 2 });
    expect(await mergeTags(w.repo, w.id("errand"), w.id("errands"))).toEqual({ ok: true });
    expect(w.tags.map((t) => t.name)).toEqual(["errands"]);
    expect([w.namesOn(w.task), w.namesOn(w.note), w.namesOn(w.series)]).toEqual([["errands"], ["errands"], ["errands"]]);
  });

  it("refuses a merge into itself, a missing tag and a bad id, changing nothing", async () => {
    const w = merging();
    const before = w.itemTags.length;
    expect(await mergeTags(w.repo, w.id("errand"), w.id("errand"))).toEqual({ ok: false, error: "Choose another tag to merge into." });
    expect(await mergeTags(w.repo, w.id("errand"), "00000000-0000-4000-b000-999999999999")).toEqual({ ok: false, error: "That tag is not here any more." });
    expect(await previewMerge(w.repo, "nope", w.id("errands"))).toEqual({ ok: false, error: "That tag is not here any more." });
    expect(w.itemTags.length).toBe(before);
  });

  it("says in the confirm how many items change and that it cannot be undone", () => {
    expect(mergePrompt("errand", "errands", 2)).toBe(
      "2 items wear #errand, including any in Recently deleted. Each will wear #errands instead. #errand is then gone. This cannot be undone.",
    );
    expect(mergePrompt("a", "b", 1)).toContain("One item wears #a");
    expect(mergePrompt("a", "b", 0)).toBe("No item wears #a, so only the tag goes. #a is then gone. This cannot be undone.");
  });
});

describe("renameTag and deleteTag", () => {
  it("renames a tag everywhere, and may change only its case", async () => {
    const w = world();
    w.tag(w.task.id, "deep");
    w.tag(w.note.id, "deep");
    const id = w.tags[0].id;
    expect(await renameTag(w.repo, id, "Focus")).toEqual({ ok: true });
    expect(await renameTag(w.repo, id, "FOCUS")).toEqual({ ok: true });
    expect([w.namesOn(w.task), w.namesOn(w.note)]).toEqual([["FOCUS"], ["FOCUS"]]);
  });

  it("refuses a name another tag has in any case, and a name with nothing in it", async () => {
    const w = world();
    w.tag(w.task.id, "deep", "Home");
    expect(await renameTag(w.repo, w.tags[0].id, "home")).toEqual({ ok: false, error: "You already have a tag called Home." });
    expect((await renameTag(w.repo, w.tags[0].id, "  ")).ok).toBe(false);
    expect(w.tags.map((t) => t.name)).toEqual(["deep", "Home"]);
  });

  it("deletes a tag from every item and keeps the items; deleting it again is fine", async () => {
    const w = world();
    w.tag(w.task.id, "deep");
    w.tag(w.note.id, "deep", "home");
    const id = w.tags[0].id;
    expect(await deleteTag(w.repo, id)).toEqual({ ok: true });
    expect(await deleteTag(w.repo, id)).toEqual({ ok: true });
    expect(w.tags.map((t) => t.name)).toEqual(["home"]);
    expect(w.namesOn(w.note)).toEqual(["home"]);
    expect(w.items).toHaveLength(3);
    expect(await deleteTag(w.repo, "not an id")).toEqual({ ok: false, error: "That tag is not here any more." });
  });
});

describe("setTagColor", () => {
  it("starts every tag with no colour, sets a palette colour on one tag and clears it with null", async () => {
    const w = world();
    w.tag(w.task.id, "deep", "home");
    expect(w.tags.map((t) => t.color)).toEqual([null, null]);
    expect(await setTagColor(w.repo, w.tags[0].id, "indigo")).toEqual({ ok: true });
    expect(w.tags.map((t) => t.color)).toEqual(["indigo", null]);
    expect(await setTagColor(w.repo, w.tags[0].id, null)).toEqual({ ok: true });
    expect(w.tags.map((t) => t.color)).toEqual([null, null]);
  });

  it.each(["red", "Moss", "", "verdigris", "#485320", undefined, 3])("refuses %j and keeps the colour", async (color) => {
    const w = world();
    w.tag(w.task.id, "deep");
    await setTagColor(w.repo, w.tags[0].id, "moss");
    expect(await setTagColor(w.repo, w.tags[0].id, color)).toEqual({ ok: false, error: "That colour is not one Axiis offers." });
    expect(w.tags[0].color).toBe("moss");
  });

  it("refuses a tag that is not there, and keeps the colour through a rename", async () => {
    const w = world();
    w.tag(w.task.id, "deep");
    const id = w.tags[0].id;
    await setTagColor(w.repo, id, "mauve");
    await renameTag(w.repo, id, "Focus");
    expect(w.tags[0]).toMatchObject({ name: "Focus", color: "mauve" });
    await deleteTag(w.repo, id);
    for (const gone of [id, "not an id"]) {
      expect(await setTagColor(w.repo, gone, "plum")).toEqual({ ok: false, error: "That tag is not here any more." });
    }
  });
});

describe("reading tags", () => {
  it("names the tags each shown item wears in one read, occurrences and overrides taking the series'", async () => {
    const w = world();
    w.tag(w.series.id, "focus");
    w.tag(w.task.id, "home", "Deep");
    const orphan = makeItem({ recurrence: { kind: "override", seriesId: w.task.id, originalOn: d("2026-10-06") } });
    let reads = 0;
    const repo = { ...w.repo, tagsForItems: (ids: Parameters<typeof w.repo.tagsForItems>[0]) => (reads++, w.repo.tagsForItems(ids)) };
    const occurrence = { ...w.series, id: w.key("2026-10-07"), recurrence: { kind: "occurrence" as const, seriesId: w.series.id, originalOn: d("2026-10-07") } };

    await setTagColor(w.repo, w.tags.find((t) => t.name === "Deep")!.id, "slate");
    expect(await tagsOfShown(repo, [w.task, w.note, occurrence, orphan], [w.series.id])).toEqual({
      names: { [w.task.id]: ["Deep", "home"], [occurrence.id]: ["focus"] },
      colors: { deep: "slate" },
    });
    expect(reads).toBe(1);
    expect(await tagsOfShown(repo, [], [])).toEqual({ names: {}, colors: {} });
    expect(reads).toBe(1);
  });

  it("lists every tag by name with its open count, a note left out of it", async () => {
    const w = world();
    w.tag(w.task.id, "home", "Deep");
    w.tag(w.series.id, "deep");
    w.tag(w.note.id, "deep");
    w.task.status = "done";
    expect(await loadTagIndex(w.repo)).toEqual([
      expect.objectContaining({ name: "Deep", open: 1 }),
      expect.objectContaining({ name: "home", open: 0 }),
    ]);
  });

  it("lists a tag's items open first, with their other tags, and finds the tag in any case", async () => {
    const w = world();
    const done = makeItem({ title: "Old one", status: "done", createdAt: new Date("2026-10-07T00:00:00Z") });
    w.items.push(done);
    w.tag(w.task.id, "deep", "home");
    w.tag(done.id, "deep");
    w.tag(w.series.id, "deep");

    const data = await loadTagged(w.repo, "DEEP", TZ, "24");
    expect(data?.tag.name).toBe("deep");
    expect(data?.rows.map((r) => [r.title, r.done, r.tags, r.when])).toEqual([
      ["Write the brief", false, ["home"], "No day yet, in the Inbox"],
      ["Standup", false, [], "Repeats every day"],
      ["Old one", true, [], "No day yet, in the Inbox"],
    ]);
    expect(await loadTagged(w.repo, "nothing", TZ, "24")).toBeNull();
  });
});
