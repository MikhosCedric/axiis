# Axiis

A solo productivity web app. One connected set of items, shown through many views.

## Glossary

**Item**: the single unit of content. Everything the user captures is an item: a task, an event, a note or a checklist. Never "todo", "entry" or "card".

**Type**: what kind of item it is. `task`, `event`, `note`, `checklist`. A type changes how an item is drawn and what it may do (a note has no schedule), not which table it lives in. An **event** happens at its time and is then over: it can be ticked, but it is never counted as open or done, and it is never left over. Tasks and checklists are what a day has to do.

**Area**: one of the user's parts of life, such as Work, Home or Health. Never "category", "project" or "list". An area may have a **Colour** from a fixed palette, or None; it tints the area's blocks on the grid and is a dot beside the area's name everywhere else. The side panel lists the areas with a tick each to show or hide them.

**Schedule**: where an item sits in time. Exactly one of *unscheduled*, *day* (planned for a date, no time) or *timed* (a start and an end). Distinct from the **due date**, which is a deadline and independent of the plan.

**Subtask**: an item whose parent is another item. At most two levels. A checklist is a parent whose children are small; a checklist line can be promoted to a task.

**Session**: a subtask with a time, made by *Plan sessions* on a task with a due date and named "<task>, session 2". Nothing marks it apart from any other timed subtask. Not a class meeting, which is an occurrence of a class.

**Series**: an item that repeats. It stores the rule, and its own schedule is the first occurrence. Only a top-level task, event or checklist with no subtasks can be one. Never "recurring task template" or "parent" (parent means subtasks).

**Occurrence**: one time a series happens. Not stored: expanded at read time and named by the key `<seriesId>~<YYYY-MM-DD>`.

**Override**: a stored item that stands in for one occurrence, with its own title, schedule, area and status. Made the first time that occurrence is changed. A skipped occurrence is an override that is dropped; restoring it opens that override again. Never "exception" in the UI.

**Tag**: a short label the user puts on any item, shown as `#name`. One item can carry several and one tag spans every area. Matched without case. On a series, the tag belongs to every occurrence. A tag may have a **Colour** from the same palette as areas, or None, shown as a dot before its `#name`. Never "label" or "category" in the UI.

**Filter**: a page narrowed to one area, one tag, or both, held in the address (`?area=<id>`, `?tag=<name>`). Said on screen as "Showing only Work" with a way out, and in every count ("1 of 2 done in Work"). Chosen from the rail's areas, A then a digit, or the palette. A filter is a lens on a view, never a view or a saved search of its own. Items do not carry a colour of their own.

**Link**: a typed edge between two items, such as a note referencing a task. Backlinks are links read in reverse.

**View**: a query over items, never its own data. The Day (as the grid or the List), the Week and the Month are views.

**Month**: the view of one calendar month as whole weeks. Each day shows what is planned on it (a timed item on every day it covers), what falls due on it, and how many more there are. Items with no day never appear on it. Capture there lands on the day in focus.

**Lists**: the view of every top-level checklist, open first, each with how many of its lines are done. A checklist's subtasks are called its lines there. A repeating checklist shows once, as its series.

**Due**: the view of every open task and checklist that has a due date, soonest first, in three groups: Past due, This week (today and the six days after) and later. Items done in the last day stay listed so a tick can be undone. A series never appears: a deadline on every occurrence would be the same date each time. Wording never counts days late.

**Left over**: open one-off tasks and checklists planned for a day before today (a day, or a time that began before today's start in the user's zone). Today names the first few below the day and moves them to today one at a time or all at once; a timed one keeps its time of day. Series occurrences are not included, since they are not stored until touched.

**Today**: the view of one local day: timed items in that day's range, day-only items on that date, and everything unscheduled.

**Grid**: the time grid the Day and the Week are drawn on (ADR-0004): hours down the page, days as columns, Any time as a row above the hours. **Block**: an item with a time, drawn on the grid as a rectangle tinted with its area's colour; the small mark inside it is its line form and its done tick. **List**: the Day as a plain agenda, the other choice of its one view switch. **Score**: the earlier Day, drawn as parallel staves, one per area, on one hour axis. Retired: the app, the landing page and the sign-in page draw the grid instead.

**Inbox**: the one name for the pile of open items with no day, as a page (`/inbox`) and as the tray under the grid of the Day and the Week, and under the List. Captured, safe, and never late. Never "Waiting", "unplanned" or "unscheduled" on screen (`unscheduled` is the code's word for the schedule). Dragging an item from the tray onto a day plans it for that time.

**Any time**: on a day, at no particular hour (a *day* schedule). Distinct from the Inbox, which has no day at all.

**Passed**: an open timed item whose end is before now. Counted in the at-a-glance line, never coloured or counted as late.

**At a glance**: the line under a day's, week's or month's title that says where it sits from today and how it stands: "Today · 3 of 10 done · now: Focus block · next: Design sync at 16:00 · 1 due", "This week · 3 days left · 15 open · 2 due · 4 in the Inbox".

**Next up**: the one to three things at the top of Today: happening now, then the next by time, then what is due, then any time.

**Focus**: a per-device switch on Today (cookie `focus`) that shows only now, the next three by time and what is due, and folds the rest of the day into one counted line.

**Due mark**: the one quiet sign of a due date wherever an item is drawn: a small flag and words ("Due today", "Past due", "Due Tue"). The flag is filled once the date has come.

**Welcome**: three skippable screens a new account's first Today opens (what Axiis is, theme, accent and areas, a first real task), remembered in the cookie `tour` and opened again from the Guide. It asks for areas, never "classes": a class is only what the Timetable makes, a weekly event with a room and a term.

**Span**: which of the three calendar views a page is, Day, Week or Month, chosen with one switch that keeps the date in focus. Never "zoom" or "mode" on screen (`mode` is the code's word for the Day's grid or List). On a narrow screen the Week shows three days from the day its address names.

**Undo note**: the one floating note that says what a change just did and offers Undo for six seconds (Ctrl Z or ⌘Z too). Never "toast" or "snackbar" on screen.

**Row actions**: the small set of actions at the end of anything that draws an item (a row, a beam, a chip, a mark): Done, Rename, Plan, Area and tags, Delete and More, shown under a resting pointer or with focus inside, also as a menu on a right-click and on keys (E, P, D, Delete, `.`). Each is the same command the detail panel uses. Never "hover menu" or "quick menu" on screen; the menu is named "Actions for" the item.

**Choose**: marking rows for one change to many (Shift, Ctrl or Cmd with a click, X, or Select mode on a touch screen), said as "3 chosen" on the bar that acts on them. Never "select" on screen, since the selected item is the one open in the detail panel.

**Recent**: the palette's list of the last few pages this browser opened that are not places (a day, a week, a month, a note, a tag). Kept per browser, never on the server.

**Capture**: adding an item from one line of text. A plain line lands in the Inbox. On Today, Week, Month, the Inbox and the palette, a day, a time, a length and tags at the line's start or end plan and tag the new task ("dentist tomorrow 9:00 #health"); a checklist captured on Lists keeps its name as typed. Must take under two seconds.

**First day**: the state of an account that has never stored an item of any type or status, deleted ones included. The day screen draws example blocks and, beside them, the **start card** (write a first task, add class times, name areas), until the first capture. An account that once had items never returns to it.

**Soft delete**: setting `deleted_at` instead of removing the row. The app never hard-deletes items; deleting a whole account cascades.

## Rules that are easy to get wrong

- A day is a half-open UTC range computed from the user's time zone. The database stores no "today" and no time zone.
- A row can never point at another user's row. Same-user integrity is a foreign-key property, not a check in app code.
- State is shown by line form (solid, dashed, hollow), never by badge colour. The accent colour means now, drag target or primary focus only.
