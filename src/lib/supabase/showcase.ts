import type { Area, AreaId, Item, ItemId, LocalDate } from "@/domain/item";
import type { Weekday } from "@/domain/recurrence";
import type { DocNode } from "@/features/notes/doc";
import { titleOf, type Stored } from "@/features/timetable/model";
import { makeItem } from "@/features/today/test-support";
import { addDays, instantAt } from "@/lib/dates";

// The made-up student behind the Store pictures, the README and the video (scripts/showcase.mjs). Nobody real is in it.
// It stands on one fixed week, so a picture taken at any hour of any day shows the same page: pin the clock to
// SHOWCASE_NOW with the `axiis-e2e-at` cookie. Loaded only by ./fake-account, which a production build drops.

/** Wednesday of a middle week of term, mid-morning. */
export const SHOWCASE_NOW = "2027-02-10T10:40";
const TODAY = "2027-02-10" as LocalDate;

export const SHOWCASE_AREAS = [
  { name: "Biology", color: "moss" },
  { name: "Chemistry", color: "slate" },
  { name: "Calculus", color: "ochre" },
  { name: "Literature", color: "plum" },
  { name: "Home", color: "clay" },
] as const satisfies readonly Pick<Area, "name" | "color">[];

const id = (n: number) => `e2e00000-0000-4000-8000-${String(700 + n).padStart(12, "0")}` as ItemId;

/** The ids the scripts open, so nothing looks them up by title. */
export const SHOWCASE = { midterm: id(40), groceries: id(20), report: id(3), cellNote: id(60) } as const;

const TERM = { start: "2027-01-11" as LocalDate, end: "2027-05-14" as LocalDate };

const text = (words: string, bold = false): DocNode => ({ type: "text", text: words, ...(bold ? { marks: [{ type: "bold" }] } : {}) });
const para = (...content: DocNode[]): DocNode => ({ type: "paragraph", content });
const heading = (words: string): DocNode => ({ type: "heading", attrs: { level: 2 }, content: [text(words)] });
const bullets = (...lines: string[]): DocNode => ({ type: "bulletList", content: lines.map((l) => ({ type: "listItem", content: [para(text(l))] })) });
const checks = (...lines: [string, boolean][]): DocNode => ({
  type: "taskList",
  content: lines.map(([l, checked]) => ({ type: "taskItem", attrs: { checked }, content: [para(text(l))] })),
});
const doc = (...content: DocNode[]): DocNode => ({ type: "doc", content });

type Class = { n: number; name: string; room: string; days: Weekday[]; first: LocalDate; from: [number, number]; to: [number, number]; area: number };
const CLASSES: Class[] = [
  { n: 80, name: "Biology", room: "Hall 3", days: ["MO", "WE"], first: "2027-01-11" as LocalDate, from: [8, 30], to: [10, 0], area: 0 },
  { n: 81, name: "Calculus II", room: "Room 214", days: ["TU", "TH"], first: "2027-01-12" as LocalDate, from: [9, 0], to: [10, 30], area: 2 },
  { n: 82, name: "World literature", room: "Room 108", days: ["MO", "WE"], first: "2027-01-11" as LocalDate, from: [13, 0], to: [14, 30], area: 3 },
  { n: 83, name: "Chemistry", room: "Hall 1", days: ["TU", "TH"], first: "2027-01-12" as LocalDate, from: [11, 0], to: [12, 30], area: 1 },
  { n: 84, name: "Chemistry lab", room: "Lab B", days: ["FR"], first: "2027-01-15" as LocalDate, from: [9, 0], to: [12, 0], area: 1 },
];

export function showcaseItems(areas: readonly Area[]): Item[] {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [bio, chem, calc, lit, home] = areas.map((a) => a.id as AreaId);
  const area = [bio, chem, calc, lit, home];
  const on = (offset: number) => addDays(TODAY, offset);
  const at = (date: LocalDate, [h, m]: [number, number]) => instantAt(date, h * 60 + m, zone);
  const timed = (offset: number, from: [number, number], to: [number, number]) => ({ kind: "timed", start: at(on(offset), from), end: at(on(offset), to) }) as const;
  const day = (offset: number) => ({ kind: "day", on: on(offset) }) as const;
  const done = (offset: number, hm: [number, number] = [17, 0]) => ({ status: "done" as const, completedAt: at(on(offset), hm) });
  const added = at(on(-9), [9, 0]);
  const make = (n: number, title: string, over: Partial<Item> = {}) => makeItem({ id: id(n), title, createdAt: added, updatedAt: added, ...over });

  return [
    ...CLASSES.map((c) =>
      make(c.n, titleOf(c.name, c.room), {
        type: "event",
        areaId: area[c.area],
        schedule: { kind: "timed", start: at(c.first, c.from), end: at(c.first, c.to) },
        recurrence: { kind: "series", rule: { freq: "weekly", interval: 1, byDay: c.days, end: { kind: "until", on: TERM.end } } },
      }),
    ),

    // Today, Wednesday.
    make(1, "Send the lab photos", { areaId: chem, schedule: day(0), ...done(0, [7, 50]) }),
    make(2, "Return the library books", { areaId: lit, schedule: day(0) }),
    make(3, "Lab report: enzymes", { areaId: bio, schedule: timed(0, [10, 15], [11, 45]), dueOn: on(2), estimateMinutes: 90 }),
    make(4, "Lunch with Ana", { type: "event", areaId: home, schedule: timed(0, [12, 0], [12, 45]) }),
    make(5, "Revise chapter 7", { areaId: bio, schedule: timed(0, [15, 0], [16, 0]), estimateMinutes: 60 }),
    make(6, "Problem set 5", { areaId: calc, schedule: timed(0, [16, 15], [17, 30]), dueOn: on(5), estimateMinutes: 75 }),
    make(7, "Gym", { type: "event", areaId: home, schedule: timed(0, [18, 0], [19, 0]) }),
    make(8, "Call home", { areaId: home, schedule: timed(0, [20, 0], [20, 20]) }),

    // Earlier this week, finished.
    make(9, "Read chapter 6", { areaId: bio, schedule: timed(-2, [15, 0], [16, 30]), ...done(-2) }),
    make(10, "Problem set 4", { areaId: calc, schedule: timed(-1, [14, 0], [15, 30]), ...done(-1) }),
    make(11, "Discussion notes", { areaId: lit, schedule: timed(-1, [16, 0], [17, 0]), ...done(-1) }),
    make(12, "Laundry", { areaId: home, schedule: timed(-2, [18, 0], [19, 0]), ...done(-2, [19, 0]) }),

    // The rest of the week: what Plan sessions made for the midterm, and life around it.
    make(13, "Biology midterm, session 1", { areaId: bio, schedule: timed(1, [14, 0], [15, 30]) }),
    make(14, "Essay outline", { areaId: lit, schedule: timed(1, [16, 0], [17, 0]), dueOn: on(7) }),
    make(15, "Biology midterm, session 2", { areaId: bio, schedule: timed(2, [14, 0], [15, 30]) }),
    make(16, "Dinner with Leo", { type: "event", areaId: home, schedule: timed(2, [18, 30], [20, 0]) }),
    make(17, "Biology midterm, session 3", { areaId: bio, schedule: timed(3, [10, 0], [11, 30]) }),
    make(18, "Film night", { type: "event", areaId: home, schedule: timed(3, [19, 0], [21, 0]) }),
    make(19, "Cook for the week", { areaId: home, schedule: timed(4, [16, 0], [17, 30]) }),
    make(27, "Long run", { type: "event", areaId: home, schedule: timed(4, [8, 0], [9, 0]) }),

    make(20, "Groceries", { type: "checklist", areaId: home, schedule: day(0) }),
    make(21, "Rice", { parentId: id(20), position: 0, ...done(0, [8, 0]) }),
    make(22, "Eggs", { parentId: id(20), position: 1 }),
    make(23, "Coffee", { parentId: id(20), position: 2 }),
    make(24, "Bananas", { parentId: id(20), position: 3 }),
    make(25, "Submit the club form", { areaId: home, schedule: day(1) }),
    make(26, "Tidy the desk", { areaId: home, schedule: day(3) }),

    // Waiting in the Inbox.
    make(30, "Find a secondhand calculator", { areaId: calc }),
    make(31, "Ask about the tutoring slot"),
    make(32, "Poster idea: tide pools", { areaId: bio }),
    make(33, "Birthday card for Mika", { areaId: home }),

    // Due, and what the countdown is for.
    make(40, "Biology midterm", { areaId: bio, dueOn: on(8), estimateMinutes: 360, schedule: { kind: "timed", start: at(on(8), [8, 30]), end: at(on(8), [10, 0]) } }),
    make(41, "Essay: first draft", { areaId: lit, dueOn: on(14), estimateMinutes: 240 }),
    make(42, "Scholarship form", { areaId: home, dueOn: on(16) }),
    make(43, "Titration write-up", { areaId: chem, dueOn: on(9), schedule: day(6) }),

    make(50, "Packing for the field trip", { type: "checklist", areaId: bio, schedule: day(16) }),
    make(51, "Boots", { parentId: id(50), position: 0, ...done(-1) }),
    make(52, "Rain jacket", { parentId: id(50), position: 1, ...done(-1) }),
    make(53, "Field notebook", { parentId: id(50), position: 2 }),
    make(54, "Sunscreen", { parentId: id(50), position: 3 }),
    make(55, "Reading list", { type: "checklist", areaId: lit }),
    make(56, "Things Fall Apart", { parentId: id(55), position: 0, ...done(-4) }),
    make(57, "The Odyssey, books 1 to 6", { parentId: id(55), position: 1 }),
    make(58, "One Hundred Years of Solitude", { parentId: id(55), position: 2 }),

    make(60, "Cell respiration", {
      type: "note",
      areaId: bio,
      updatedAt: at(on(0), [9, 55]),
      body: doc(
        para(text("Glucose in, ATP out.", true), text(" Three stages, and where each one happens:")),
        bullets("Glycolysis, in the cytoplasm: 2 ATP", "Krebs cycle, in the matrix: 2 ATP", "Electron transport, on the inner membrane: about 28 ATP"),
        heading("Ask in class"),
        checks(["Why is the ATP count a range?", true], ["What happens without oxygen?", false]),
      ),
    }),
    make(61, "Essay ideas", { type: "note", areaId: lit, updatedAt: at(on(-1), [17, 10]), body: doc(para(text("Home as a place you leave, and as a place you carry. Compare Okonkwo and Odysseus: who gets to go back?"))) }),
    make(62, "Titration steps", { type: "note", areaId: chem, updatedAt: at(on(-5), [12, 5]), body: doc(para(text("Rinse the burette with the solution first. Swirl, then one drop at a time near the end point."))) }),
    make(63, "Integrals to remember", { type: "note", areaId: calc, updatedAt: at(on(-6), [10, 40]), body: doc(para(text("By parts when one piece gets simpler as you differentiate it. Check by differentiating the answer."))) }),

    // The month around it, so Month and Year have something to show.
    make(70, "Quiz: limits", { areaId: calc, schedule: day(-13), ...done(-13) }),
    make(71, "Lab report: density", { areaId: chem, schedule: day(-9), ...done(-9) }),
    make(72, "Reading response", { areaId: lit, schedule: day(-7), ...done(-7) }),
    make(73, "Library shift", { type: "event", areaId: home, schedule: timed(-5, [15, 0], [18, 0]) }),
    make(74, "Library shift", { type: "event", areaId: home, schedule: timed(9, [15, 0], [18, 0]) }),
    make(75, "Field trip", { type: "event", areaId: bio, schedule: timed(17, [7, 0], [16, 0]) }),
    make(76, "Group project check-in", { type: "event", areaId: chem, schedule: timed(12, [15, 0], [16, 0]) }),
    make(77, "Dentist", { type: "event", areaId: home, schedule: timed(13, [16, 0], [16, 45]) }),
  ];
}

export function showcaseTimetable(): Stored {
  const work = (...ns: number[]) => ns.map((n) => ({ id: id(n) }));
  return {
    term: TERM,
    breaks: [{ from: "2027-03-22" as LocalDate, to: "2027-03-26" as LocalDate, name: "Mid-term break" }],
    classes: CLASSES.map((c) => ({
      id: id(c.n),
      room: c.room,
      ...(c.n === 80 ? { work: [{ id: id(40), exam: true }, ...work(3, 5, 9, 60)] } : {}),
      ...(c.n === 81 ? { work: work(6, 10) } : {}),
      ...(c.n === 82 ? { work: work(41, 14, 55) } : {}),
      ...(c.n === 83 ? { work: work(43, 71, 62) } : {}),
    })),
  };
}

export const SHOWCASE_TAGS: readonly [ItemId, string][] = [
  [id(3), "lab"],
  [id(43), "lab"],
  [id(62), "lab"],
  [id(40), "exam"],
  [id(60), "exam"],
  [id(2), "errands"],
  [id(20), "errands"],
  [id(57), "reading"],
  [id(55), "reading"],
];

/** Counted down to: the midterm, the essay and the field trip. */
export const SHOWCASE_PINS: readonly ItemId[] = [id(40), id(41), id(75)];

/** What the notes are about: the respiration note goes with the midterm and its reading, the essay ideas with the essay. */
export const SHOWCASE_LINKS: readonly [from: ItemId, to: ItemId][] = [
  [id(60), id(40)],
  [id(60), id(9)],
  [id(61), id(41)],
];

export const showcaseGoals = (areas: readonly Area[]) => [
  { title: "Finish the term strong", targetOn: TERM.end, areaId: null, items: [id(9), id(10), id(71), id(72), id(70), id(3), id(6), id(41)] },
  { title: "Write the literature essay", targetOn: "2027-03-05" as LocalDate, areaId: areas[3].id, items: [id(11), id(14), id(41), id(61)] },
  { title: "Run 10 km without stopping", targetOn: "2027-06-06" as LocalDate, areaId: areas[4].id, items: [id(27)] },
];
