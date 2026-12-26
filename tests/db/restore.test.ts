import { beforeAll, describe, expect, it } from "vitest";
import { AREA_LIMIT } from "@/features/account/commands";
import { EXPORT_TABLES, exportChunks, type AxiisExport, type ExportTable } from "@/features/account/export";
import { restoreBatch } from "@/features/restore/commands";
import { idFor, planRestore, readBackup, type Present, type RestorePlan } from "@/features/restore/plan";
import { runRestore } from "@/features/restore/run";
import type { RestoreRepo } from "@/lib/restore/repo";
import { SupabaseRestoreRepo, TARGETS } from "@/lib/restore/supabase-repo";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const rowsOf = (userId: string, table: ExportTable) => {
  const { columns, orderBy } = EXPORT_TABLES[table];
  return db.asUser(userId, async (tx) => (await tx.query<{ row: unknown }>(`select to_jsonb(r) as row from (select ${columns} from ${table} order by ${orderBy.join(", ")}) r`)).rows.map((r) => r.row));
};

async function exported(userId: string): Promise<string> {
  let text = "";
  const read = async (table: ExportTable, from: number, to: number) => (await rowsOf(userId, table)).slice(from, to + 1);
  for await (const chunk of exportChunks(read, { user: { id: userId, email: null, createdAt: null }, exportedAt: new Date() })) text += chunk;
  return text;
}

/** Stands in for the PostgREST client: the same selects and `on conflict do nothing` inserts, as SQL under the user's RLS. */
function repoFor(userId: string): RestoreRepo {
  const client = {
    from: (table: string) => ({
      select: (columns: string) => ({
        order: (by: string) => ({
          range: async (from: number, to: number) => ({
            data: await db.asUser(userId, async (tx) => {
              const names = columns.replace(/(\w+):(\w+)/g, "$2 as $1");
              return (await tx.query<{ row: unknown }>(`select to_jsonb(r) as row from (select ${names} from ${table} order by ${by} limit $1 offset $2) r`, [to - from + 1, from])).rows.map((r) => r.row);
            }),
            error: null,
          }),
        }),
      }),
      upsert: async (rows: Record<string, unknown>[], { onConflict }: { onConflict: string }) => {
        const names = Object.keys(rows[0]).join(",");
        try {
          await db.asUser(userId, (tx) =>
            tx.query(`insert into ${table} (${names}) select ${names} from jsonb_populate_recordset(null::${table}, $1::jsonb) on conflict (${onConflict}) do nothing`, [JSON.stringify(rows)]),
          );
          return { error: null };
        } catch (error) {
          return { error };
        }
      },
    }),
  };
  return new SupabaseRestoreRepo(client as never, userId);
}

async function restore(userId: string, text: string): Promise<{ plan: RestorePlan; result: Awaited<ReturnType<typeof runRestore>>; waits: number }> {
  const repo = repoFor(userId);
  const present: Present = await repo.present();
  const file = readBackup(text, userId);
  if (!file.ok) throw new Error(file.error);
  const plan = planRestore(file.backup, present, AREA_LIMIT);
  let waits = 0;
  // A minute of the database's counters passes with each pause.
  const sleep = async () => {
    waits++;
    await db.admin.query("update write_counters set window_start = window_start - interval '61 seconds'");
  };
  const result = await runRestore(plan.batches, (b) => restoreBatch(repo, b.table, b.rows), { onRows: () => {}, sleep });
  return { plan, result, waits };
}

/** An account with one of everything the export carries. */
async function fullAccount() {
  const userId = await db.createUser();
  const ids = await db.asUser(userId, async (tx) => {
    const one = async (sql: string, params: unknown[] = []) => (await tx.query<{ id: string }>(`${sql} returning id`, params)).rows[0].id;
    const area = await one("insert into areas (name, color) values ('Biology', 'moss')");
    const essay = await one(
      "insert into items (type, title, status, completed_at, start_at, end_at, due_on, estimate_minutes, area_id) values ('task', 'Essay', 'done', '2026-12-01T10:00Z', '2026-12-01T09:00Z', '2026-12-01T10:00Z', '2026-12-05', 60, $1)",
      [area],
    );
    const step = await one("insert into items (type, title, parent_id) values ('task', 'Outline', $1)", [essay]);
    const lecture = await one("insert into items (type, title, start_at, end_at, rrule, area_id) values ('event', 'Lecture', '2026-12-01T09:00Z', '2026-12-01T10:00Z', 'FREQ=WEEKLY;BYDAY=TU', $1)", [area]);
    const moved = await one("insert into items (type, title, scheduled_on, series_id, original_on) values ('event', 'Lecture, moved', '2026-12-09', $1, '2026-12-08')", [lecture]);
    const body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "See the essay", marks: [{ type: "link", attrs: { href: `/today?item=${essay}` } }] }] }] };
    const note = await one("insert into items (type, title, body, body_text) values ('note', 'Cells', $1, 'See the essay')", [JSON.stringify(body)]);
    const tag = await one("insert into tags (name, color) values ('exam', 'plum')");
    const goal = await one("insert into goals (title, area_id) values ('Pass biology', $1)", [area]);
    await tx.query("insert into item_tags (item_id, tag_id) values ($1, $2)", [essay, tag]);
    await tx.query("insert into links (from_id, to_id) values ($1, $2)", [note, essay]);
    await tx.query("insert into goal_items (goal_id, item_id) values ($1, $2)", [goal, essay]);
    await tx.query("insert into templates (name, kind, payload) values ('Lab', 'checklist', $1)", [JSON.stringify({ title: "Lab", type: "checklist", areaId: area, tags: [], lines: [{ title: "Goggles" }] })]);
    await tx.query("insert into timetables (term_start, term_end, classes) values ('2026-09-01', '2026-12-20', $1)", [JSON.stringify([{ id: lecture, room: "B12", work: [{ id: essay, exam: true }] }])]);
    return { area, essay, step, lecture, moved, note, tag, goal };
  });
  return { userId, ids };
}

const TABLES = Object.keys(EXPORT_TABLES) as ExportTable[];
/** What came back, without the times the database sets itself. */
async function contents(userId: string) {
  const out: Record<string, unknown> = {};
  for (const table of TABLES) {
    out[table] = ((await rowsOf(userId, table)) as Record<string, unknown>[]).map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== "created_at" && k !== "updated_at")));
  }
  return out;
}

const wipe = (userId: string) =>
  db.asUser(userId, async (tx) => {
    for (const table of ["timetables", "templates", "goal_items", "goals", "item_tags", "links"]) await tx.query(`delete from ${table}`);
    await tx.query("delete from items where parent_id is not null or series_id is not null");
    for (const table of ["items", "tags", "areas"]) await tx.query(`delete from ${table}`);
  });

describe("restoring an exported file", () => {
  it("brings back everything an account lost, as it was", async () => {
    const { userId } = await fullAccount();
    const [text, before] = [await exported(userId), await contents(userId)];
    await wipe(userId);
    const { plan, result } = await restore(userId, text);
    expect(result).toEqual({ ok: true, refused: 0 });
    expect(plan.adds).toMatchObject({ items: 5, tags: 1, goals: 1, templates: 1, timetable: true });
    expect(await contents(userId)).toEqual(before);
    const { rows } = await db.admin.query<{ body_text: string }>("select body_text from items where user_id = $1 and type = 'note'", [userId]);
    expect(rows[0].body_text).toBe("See the essay");
  });

  it("adds only what is missing and changes nothing that is there", async () => {
    const { userId, ids } = await fullAccount();
    const text = await exported(userId);
    await db.asUser(userId, async (tx) => {
      await tx.query("update items set title = 'Essay, second draft' where id = $1", [ids.essay]);
      await tx.query("delete from item_tags");
      await tx.query("delete from items where id = $1", [ids.note]);
      await tx.query("update items set deleted_at = now() where id = $1", [ids.moved]);
    });
    const { plan, result } = await restore(userId, text);
    expect(result).toEqual({ ok: true, refused: 0 });
    expect(plan.adds).toEqual({ items: 1, areas: 0, tags: 0, goals: 0, templates: 0, timetable: false });
    expect([plan.here, plan.trashed]).toEqual([3, 1]);
    const after = (await contents(userId)) as Record<string, Record<string, unknown>[]>;
    expect(after.items.find((i) => i.id === ids.essay)?.title).toBe("Essay, second draft");
    expect(after.items.find((i) => i.id === ids.moved)?.deleted_at).not.toBeNull();
    // The essay's tag was taken off since, so it stays off; the note's link comes back with the note.
    expect(after.item_tags).toEqual([]);
    expect(after.links).toHaveLength(1);
  });

  it("moves into another account while the first is still there, links inside notes and the timetable included", async () => {
    const { userId, ids } = await fullAccount();
    const text = await exported(userId);
    const other = await db.createUser();
    expect((await restore(other, text)).result).toEqual({ ok: true, refused: 0 });

    const mine = (id: string) => idFor(id, other);
    const now = (await contents(other)) as Record<string, Record<string, unknown>[]>;
    // Work, Home and Health are in every new account, and count as the file's own.
    expect(now.areas.map((a) => a.name).sort()).toEqual(["Biology", "Health", "Home", "Work"]);
    expect(now.items.map((i) => i.id).sort()).toEqual([ids.essay, ids.step, ids.lecture, ids.moved, ids.note].map(mine).sort());
    expect(JSON.stringify(now.items.find((i) => i.type === "note")?.body)).toContain(`/today?item=${mine(ids.essay)}`);
    expect(now.timetables[0].classes).toEqual([{ id: mine(ids.lecture), room: "B12", work: [{ id: mine(ids.essay), exam: true }] }]);
    expect((now.templates[0].payload as { areaId: string }).areaId).toBe(mine(ids.area));
    expect(await contents(userId)).toMatchObject({ items: expect.arrayContaining([expect.objectContaining({ id: ids.essay })]) });

    // A second time adds nothing.
    const again = await restore(other, text);
    expect(again.plan.batches).toEqual([]);
  });

  it("keeps to the per-minute limits, and finishes", async () => {
    const userId = await db.createUser();
    await db.seed("insert into items (user_id, type, title) select $1, 'task', 'Task ' || n from generate_series(1, 330) n", [userId]);
    const text = await exported(userId);
    await db.asUser(userId, (tx) => tx.query("delete from items"));
    const { result, waits } = await restore(userId, text);
    expect(result).toEqual({ ok: true, refused: 0 });
    expect(waits).toBe(3);
    expect(await rowsOf(userId, "items")).toHaveLength(330);
  });

  it("leaves out only the rows the database refuses", async () => {
    const { userId, ids } = await fullAccount();
    const file: AxiisExport = JSON.parse(await exported(userId));
    await wipe(userId);
    const essay = file.items.find((i) => i.id === ids.essay)!;
    // Ends before it starts, which the schema's own check refuses; and a colour and a type nobody has.
    essay.endAt = "2026-12-01T08:00:00.000Z";
    file.tags[0].color = "neon";
    file.items.find((i) => i.id === ids.note)!.type = "poem";
    const { result } = await restore(userId, JSON.stringify(file));
    // The essay, its step, its tag, its link, its goal's hold on it, and the note.
    expect(result).toEqual({ ok: true, refused: 6 });
    const left = (await rowsOf(userId, "items")) as { id: string }[];
    expect(left.map((i) => i.id).sort()).toEqual([ids.lecture, ids.moved].sort());
  });

  it("cannot write to someone else's account", async () => {
    const { userId, ids } = await fullAccount();
    const stranger = await db.createUser();
    const repo = repoFor(stranger);
    // Rows named by the first account's ids, sent straight to the action: nothing of theirs changes, and none is linked to.
    await restoreBatch(repo, "items", [{ ...(JSON.parse(await exported(userId)) as AxiisExport).items.find((i) => i.id === ids.essay)!, areaId: null, title: "Mine now" }]);
    const answer = await restoreBatch(repo, "links", [{ id: idFor(ids.note, stranger), fromId: ids.note, toId: ids.essay, kind: "reference" }]);
    expect(answer).toEqual({ ok: true, refused: 1 });
    expect(((await rowsOf(userId, "items")) as { id: string; title: string }[]).find((i) => i.id === ids.essay)?.title).toBe("Essay");
    expect(await rowsOf(stranger, "items")).toEqual([]);
  });

  it("names a real table and key for every section", async () => {
    for (const { table, key } of Object.values(TARGETS)) {
      const { rows } = await db.admin.query("select 1 from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = any($2)", [table, key.split(",")]);
      expect(rows, table).toHaveLength(key.split(",").length);
    }
  });
});
