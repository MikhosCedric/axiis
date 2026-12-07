import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ItemId, LocalDate } from "@/domain/item";
import { makeItem } from "@/features/today/test-support";
import { buildYear, parseYear, yearOf } from "@/features/year/model";
import { YearView } from "@/features/year/year-view";
import { addDays, instantAt, parseLocalDate } from "@/lib/dates";
import { devHarnessEnabled } from "@/lib/dev-harness";

export const metadata: Metadata = { title: "Year harness" };

const ZONE = "Europe/London";

/**
 * Dev only: the Year over in-memory fixtures. `?at=2027-06-15` pins today, `?y=2028` shows another year, `?empty`
 * shows a year with nothing in it.
 */
export default async function YearHarnessPage({ searchParams }: PageProps<"/dev/year">) {
  if (!devHarnessEnabled()) notFound();
  const query = await searchParams;
  const today = parseLocalDate(query.at) ?? ("2027-06-15" as LocalDate);
  const year = parseYear(query.y) ?? yearOf(today);
  const empty = query.empty !== undefined;
  const y = String(year).padStart(4, "0");
  const on = (md: string) => `${y}-${md}` as LocalDate;
  let n = 0;
  const id = () => `00000000-0000-4000-a000-${String(++n).padStart(12, "0")}` as ItemId;
  const day = (date: LocalDate, done = false) =>
    makeItem({ id: id(), title: "Planned", schedule: { kind: "day", on: date }, status: done ? "done" : "open", completedAt: done ? new Date() : null });
  const timed = (date: LocalDate, start: number) =>
    makeItem({ id: id(), title: "Timed", schedule: { kind: "timed", start: instantAt(date, start, ZONE), end: instantAt(date, start + 60, ZONE) } });
  // A spread of quiet and full days: weekdays get one to seven items in a repeating pattern, weekends stay light.
  const scheduled = empty
    ? []
    : Array.from({ length: 365 }, (_, i) => addDays(on("01-01"), i)).flatMap((date, i) => {
        const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
        const count = weekday === 0 || weekday === 6 ? (i % 5 === 0 ? 1 : 0) : [1, 2, 0, 4, 3, 7, 1, 2, 5][i % 9];
        const past = date < today;
        return Array.from({ length: count }, (_, k) => (k % 2 ? timed(date, 9 * 60 + k * 60) : day(date, past && (i % 4 === 0 || k === 0))));
      });
  const data = buildYear({
    year,
    today,
    timeZone: ZONE,
    scheduled,
    term: empty
      ? null
      : {
          term: { start: on("01-11"), end: on("07-16") },
          breaks: [
            { from: on("02-15"), to: on("02-19"), name: "Half term" },
            { from: on("04-05"), to: on("04-16"), name: "Spring break" },
          ],
        },
    countdowns: empty ? [] : [{ on: on("05-24"), title: "Chemistry exam" }, { on: on("08-02"), title: "Flight to Cebu" }],
    goals: empty ? [] : [{ on: on("09-30"), title: "Finish the thesis" }],
  });
  return (
    <YearView
      data={data}
      nav={
        <h1 id="year-h" className="headline">
          {year}
        </h1>
      }
    />
  );
}
