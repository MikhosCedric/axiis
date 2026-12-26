import type { ItemType } from "@/domain/item";
import type { BeamState } from "@/features/today/model";

/*
 * What the Guide says about capture words, kinds, line forms and the words on screen. Kept apart from the
 * Guide's component so the public Help page reads the same sentences.
 */

export const CAPTURE_WORDS: [string, string][] = [
  [
    "Days",
    "today, tomorrow, tonight, a weekday, next friday, next week, this weekend, next month, end of month, in 3 days, in 2 months, 20 dec, dec 20, 20/12 (day first), 2026-12-24",
  ],
  [
    "After a word",
    "for, on or by before a day plans that day (“call mum on friday”, “groceries for sunday”), at the end of the line only, so “plan for monday’s meeting” and “waiting for godot” stay as typed; “rent due by friday” is still a deadline",
  ],
  ["Times", "9:00, 14:30, 9am, 2:30pm, noon, midnight, at 9, or 9 and 0930 right after a day; a range as 2-3pm or from 2 to 3:30pm. A time with no day plans for today, or, on another day’s page, for that day; today, tomorrow and dates still count from today"],
  ["Soon", "in 12 minutes: today at that minute; in 2 hours: up to the next quarter hour. Tomorrow past midnight"],
  ["Length", "after a time, 1h, 15m, 90min or for 45m; otherwise 30 minutes"],
  ["Due", "due friday or due 20 dec sets the deadline, apart from the day it is planned; later, Due… in a row’s More menu changes it"],
  ["Estimate", "~30m, ~1h, ~1h30 or ~90m says how long it will take; the detail panel's Estimate row changes it"],
  ["Areas and tags", "@work files it under that area (any case, an area you have); #health tags it"],
  [
    "Kept as typed",
    "everything else, a word after a backslash (\\friday), and a whole line in quotes. The line under the field says what was understood, and an @name that matches no area",
  ],
  [
    "Templates",
    "/t and a name (“/t packing”) adds a fresh copy of that template, on the day a Day page shows or in the Inbox. Keep one with Save as template in a checklist’s menu or an item’s details; the palette’s “New from template” and the Lists page add one too",
  ],
  ["Pasting lines", "paste several lines and the field offers one item per line or a checklist named by the first line; Enter keeps them as one line"],
];

export const KINDS: { type: ItemType; term: string; says: string }[] = [
  { type: "task", term: "Task", says: "Something to do. A ring you tick; it can move." },
  { type: "event", term: "Event", says: "Something at a fixed time. It says its whole time." },
  { type: "checklist", term: "Checklist", says: "A list of small lines. Its mark is a rounded square." },
];

export const STATES: { state: BeamState; term: string; says: string }[] = [
  { state: "planned", term: "Planned", says: "An open ring: still to come, or with no time yet." },
  { state: "live", term: "Happening", says: "A green ring: its time is now." },
  { state: "done", term: "Done", says: "A filled ring with a check. A done block fades and its title is struck; in the List, done items fold into one Done line." },
];

export const WORDS: [string, string][] = [
  ["Inbox", "What you captured with no day yet. Nothing there is late."],
  ["Any time", "On a day, at no particular hour: the row above the hours."],
  ["Passed", "Its time is over and it was never ticked."],
  ["Due", "A deadline, apart from when you planned it. The flag fills once the day has come. The number beside Due counts what is due today or earlier and not done."],
  ["Planned and free", "Under a day's date: the time its timed items take plus the estimates of what has no time, and what is left of the hours the grid shows. When the estimates need more, it says by about how much."],
  ["First free time", "In Plan (P, or a swipe to the left on a phone), for something on a day: puts it in the day's first gap between 8:00 and 22:00 that is long enough for its estimate, or for half an hour without one."],
  ["Plan sessions", "In the details of a task with a due date: say how much time it needs in all and each sitting, and it finds free times between 8:00 and 22:00 on the days before it is due. Nothing is saved until Add. Each session is a subtask with a time, so it can be moved, ticked or deleted like any other."],
  ["Countdown", "A task, checklist or event with a date that you pinned (Pin as a countdown in its details or its More menu). Today names the nearest three with the days left; the Countdowns page (G then C) has them all. Once the day has gone it leaves Today and waits under Past until you remove it."],
  ["Left over", "Planned for an earlier day and still open: a strip beside today, and a line on the Week and the Month."],
  ["Timetable", "Set the term once, add each class with its weekdays and times, and add the breaks. Classes repeat on the Day, Week and Month until the term ends and skip the breaks; changing a class changes every week of it."],
  ["Year", "Twelve small months (Year in the side panel, or Y). A day's shade says how much is planned on it, from none to six or more, and an outline means all of it is done. A line runs under the term's days, with gaps for the breaks; a dot marks a countdown and a diamond a goal's target day. Choose a day to open it, or a month's name to open the month; arrows move between days, and [ and ] step the year."],
  ["Coursework", "A task, checklist or note linked to one class: choose the class in the Class menu of its details, or add the next step on the class's own page (open a class from the Timetable, or Open the class page in a class's details). Turn on Exam for a dated task and it counts down on Today; turn it off and the countdown goes."],
  ["Goals", "Something bigger than a task, such as finishing a thesis. Make one under Goals, then choose it in the Goal menu of any item’s details or with Add to goal… in a row’s actions, or add the next step from the goal’s own page. Each goal says how many of its items are done, never how far behind. Complete, archive, restore or delete it from its page; deleting a goal leaves its items in your lists, and Undo brings it back."],
  ["Linked from", "The notes and items that link to this one, in its details or beside a note. In a note, type [[ and a title to link a task or note, or to make a new note."],
  [
    "Lately",
    "In a repeating task’s or checklist’s details: its last 14 times, a hollow ring when done (as everywhere), a dashed ring when skipped and a small quiet dot when not done, then how many in a row and how many in the last 30 days. A skipped time does not count either way.",
  ],
  [
    "Archived",
    "Put away, not deleted, on every device. A checklist is archived from its More menu on Lists and waits under Archived at the foot of the page; an area is archived in Settings, and its items leave your views. Search still finds both. Hiding an area with its tick in the side panel is for this device only.",
  ],
  [
    "Accent and paper",
    "In Settings, Display, for this device: the accent is the colour of now, focus and a drop target (Verdigris, Cobalt, Violet or Magenta), and the paper is the page's tone (Chalk, Cream or Grey), each with its night side. Compact tightens rows and calendar blocks. Reset brings back Verdigris on Chalk.",
  ],
  ["Pages in the menu", "In Settings, Display, for this device: untick a page you do not use and it leaves the side panel, or More on a phone. It keeps what is in it, and search still opens it."],
  ["Search", "Finds any task, event, checklist or note by its words. The first results show; Show more at the foot brings the next ones."],
  [
    "Reminders",
    "In Settings, for each phone or browser by itself: a message ten minutes before a timed item starts, and one at 8:00 with what is due today and tomorrow, even with Axiis closed. Tap one to open its item. On an iPhone, add Axiis to the Home Screen first. Signing out ends them on that device.",
  ],
  [
    "Calendar feed",
    "A private link, made in Settings, that Google Calendar, Apple Calendar or Outlook can subscribe to. It shows the titles of your timed and day-only items, read-only. Anyone with the link can see them; make a new link or turn it off there.",
  ],
  [
    "Weekly review",
    "Six short steps at /review (G then R, or the link on the Week): what you finished, what is left over, the Inbox, what is due in the next two weeks, the coming week by day, then done. [ and ] step back and on.",
  ],
];
