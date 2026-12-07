import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Stored } from "@/features/timetable/model";
import { SupabaseTimetableRepo } from "./supabase-repo";

type Row = { term_start: string; term_end: string; breaks: unknown[]; classes: { id: string; room: string }[]; updated_at: string };

/**
 * Just enough of PostgREST for the timetable row: a read, an insert, and an update conditional on `updated_at`.
 * `meanwhile` runs once, between the first read and the first write, as another request landing in that gap.
 */
function fakeDb(start: Row | null, meanwhile?: (row: Row) => Row) {
  const state = { row: start, version: 1, writes: 0 };
  let interfere = meanwhile;
  const stamp = () => `2030-01-01T00:00:00.00000${state.version++}+00:00`;
  const db = {
    from: () => ({
      select: () => ({ limit: async () => ({ data: state.row ? [structuredClone(state.row)] : [], error: null }) }),
      insert: async (values: Omit<Row, "updated_at">) => {
        if (state.row) return { error: { message: "duplicate key", code: "23505" } };
        state.row = { ...values, updated_at: stamp() };
        state.writes++;
        return { error: null };
      },
      update: (values: Omit<Row, "updated_at">) => ({
        eq: (_column: string, version: string) => ({
          select: async () => {
            if (interfere && state.row) {
              state.row = { ...interfere(state.row), updated_at: stamp() };
              interfere = undefined;
            }
            if (!state.row || state.row.updated_at !== version) return { data: [], error: null };
            state.row = { ...values, updated_at: stamp() };
            state.writes++;
            return { data: [{ user_id: "me" }], error: null };
          },
        }),
      }),
    }),
  };
  return { db: db as unknown as SupabaseClient, state };
}

const ID_A = "00000000-0000-4000-8000-00000000000a";
const ID_B = "00000000-0000-4000-8000-00000000000b";
const row = (classes: Row["classes"]): Row => ({ term_start: "2030-03-04", term_end: "2030-03-29", breaks: [], classes, updated_at: "2030-01-01T00:00:00+00:00" });
const addRoom = (room: string) => (current: Stored | null) => current && { ...current, classes: current.classes.map((c) => ({ ...c, room })) };

describe("SupabaseTimetableRepo.modify", () => {
  it("applies the change again to a row another request wrote in between, keeping that write", async () => {
    const { db, state } = fakeDb(row([{ id: ID_A, room: "" }]), (r) => ({ ...r, classes: [...r.classes, { id: ID_B, room: "" }] }));
    await new SupabaseTimetableRepo(db).modify(addRoom("B12"));
    expect(state.row!.classes).toEqual([
      { id: ID_A, room: "B12" },
      { id: ID_B, room: "B12" },
    ]);
  });

  it("makes the row when there is none, and writes nothing when the change says so", async () => {
    const { db, state } = fakeDb(null);
    const repo = new SupabaseTimetableRepo(db);
    await repo.modify(() => ({ term: { start: "2030-03-04", end: "2030-03-29" }, breaks: [], classes: [] }) as unknown as Stored);
    expect(state.row?.term_start).toBe("2030-03-04");
    await repo.modify(() => null);
    expect(state.writes).toBe(1);
  });
});
