/**
 * What has changed in Axiis, newest first, in the words a person using it would use. Dates are the days the
 * change reached the live app; each comes from `docs/PROGRESS.md`. Add an entry at the top when something
 * a person can see or use ships. Fixes that change nothing visible are left out.
 */
export type ChangelogEntry = {
  /** ISO calendar date, `YYYY-MM-DD`. */
  date: string;
  title: string;
  /** One or two plain sentences. No exclamation marks, no praise. */
  body: string;
};

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    date: "2026-12-29",
    title: "Less on every row on a phone",
    body: "Due takes two lines instead of four, Inbox and Done have one small button a row, and an item opens on its title. The dots in Month are in your areas' colours, and Year opens on this month with its name in sight. Tags are renamed and merged in Settings, and a class is removed from inside Edit.",
  },
  {
    date: "2026-12-29",
    title: "Search says when and where",
    body: "Search results now show the day and time of each match and its area, so two things with the same name are easy to tell apart. A goal’s page is tidier too.",
  },
  {
    date: "2026-12-29",
    title: "Notes have less around them",
    body: "The space beside a note shows only what is there: its area and the things it is linked to. On a phone every writing tool, checklists included, is in reach without scrolling the bar.",
  },
  {
    date: "2026-12-29",
    title: "Checklists are quicker to use",
    body: "A checklist now opens on its lines, ready to tick, with its dates and settings below. Lists shows what is left on each one, and has a New checklist button.",
  },
  {
    date: "2026-12-29",
    title: "Tag numbers match",
    body: "The number beside each tag now counts tasks and checklists only. A tag’s own page says how many events and notes carry it too, apart from what is left to do.",
  },
  {
    date: "2026-12-29",
    title: "Area numbers match",
    body: "The number beside each area in the side panel now counts tasks and checklists only. Classes, shifts and other events are left out, as they are everywhere else.",
  },
  {
    date: "2026-12-29",
    title: "A front page for students",
    body: "The front page shows how Axiis finds time to study before an exam, on a week you can change, and answers common questions such as iPhone use, working offline and who can read your items. Sign-in is quieter too.",
  },
  {
    date: "2026-12-29",
    title: "Your timetable, drawn",
    body: "Timetable now opens with your week: each class as a block in its colour, on its day, at its time. Tap one for its page. The list, breaks and term dates are below it.",
  },
  {
    date: "2026-12-29",
    title: "Tidier on small screens",
    body: "Month’s list on a phone no longer runs off the right edge, and the side panel shows more of your areas on a short laptop screen. The weekly review and class pages say less twice.",
  },
  {
    date: "2026-12-29",
    title: "Classes are not chores",
    body: "Events such as classes and shifts no longer count as things left to do. The counts under a day, week, month and year hold tasks and checklists, an event that is over fades on the calendar, and Left over never lists one.",
  },
  {
    date: "2026-12-28",
    title: "Colour from the start",
    body: "A new account’s Work, Home and Health each start with a colour, so its first blocks are easy to tell apart. Accounts that already exist keep the colours they have; Settings, Areas changes them.",
  },
  {
    date: "2026-12-28",
    title: "A clearer first day",
    body: "A new account’s first day now looks like every other day, with a card beside it to write a first task, add class times or name your areas. The welcome says “Your areas” and lists them, since areas are the groups in the side panel; classes with days and times live in Timetable.",
  },
  {
    date: "2026-12-28",
    title: "A way to write to us",
    body: "Axiis has a mailbox: axiisplanner@gmail.com. It is in Help, for problems and ideas, and on the privacy and terms pages, which are now complete and dated.",
  },
  {
    date: "2026-12-28",
    title: "Quieter rows and whole times",
    body: "On a phone, a block in the Week shows when it starts instead of a time cut off halfway; tap it for the rest. On a computer, the buttons of an area in Settings appear when you point at its row. Done says its count once, and Help has a way back into Axiis when you are signed in.",
  },
  {
    date: "2026-12-26",
    title: "Choose the pages in the menu",
    body: "In Settings, Display, untick the pages you do not use, such as Goals, Timetable or Tags. They leave the side panel, or More on a phone, and keep everything in them. Search and the keyboard still open them, and a tick brings them back.",
  },
  {
    date: "2026-12-26",
    title: "Restore from a file",
    body: "The file you export can now be put back. In Settings, under Your data and help, choose Restore from a file. Axiis says what is missing first, then adds only that: nothing you have is changed or removed. It works in a new account too, so an export kept on your phone or computer is a real backup.",
  },
  {
    date: "2026-12-25",
    title: "Plan sessions before a due date",
    body: "Open a task that has a due date and choose Plan sessions. Say how much time it needs and how long each sitting is, and Axiis finds free times around your classes and events, spread over the days before it is due. You see the times first; Add puts them on your calendar as steps of the task, and Undo takes them away.",
  },
  {
    date: "2026-12-24",
    title: "A welcome for new accounts",
    body: "The first time you sign in, three short screens say what Axiis does, let you choose its look and add your classes, and help you put a first real task on your day. Skip it any time. To see it on an account you already have, open the Guide and choose “See the welcome again”.",
  },
  {
    date: "2026-12-24",
    title: "The notes list keeps up",
    body: "Going back to Notes after writing, renaming or deleting one could show the list as it was before. The note was always saved; now the list shows it too.",
  },
  {
    date: "2026-12-24",
    title: "Pages that are ready when you click",
    body: "On a computer, Day, Week, Month, Inbox, Due and Notes open at once, without a grey outline first. Steps pressed quickly all count: back then on is where you were, and three weeks on is three, by the arrows or by [ and ]. A search result on a phone is swiped or held like any other row.",
  },
  {
    date: "2026-12-24",
    title: "First free time",
    body: "Plan has a new choice for anything on a day: First free time puts it in the first gap between 8:00 and 22:00 that is long enough for its estimate, or for half an hour without one. It says when that is, and Undo puts it back.",
  },
  {
    date: "2026-12-24",
    title: "Lists with less in them",
    body: "The day's list no longer writes Inbox beside every waiting row. On a phone, Due, Lists and Done have more air, the handle that reorders a checklist is at the end of its row, and a note is swiped or held like any other row.",
  },
  {
    date: "2026-12-24",
    title: "No blank bar at the top of a phone",
    body: "Going to another page by a tap left an empty bar above its title, with only the search icon in it, until the app was opened again. Pages now start at the top every time.",
  },
  {
    date: "2026-12-24",
    title: "Settings, one part at a time on a phone",
    body: "Settings opens as a short list on a phone, and each part opens on its own from it at once. Choices such as the theme and the time format use the same sliding switch as the rest of the app, on every size of screen.",
  },
  {
    date: "2026-12-23",
    title: "A new front page",
    body: "The front page shows Axiis as it is now, with a phone you can try: choose a day, tick a row. What it does is a short list in four groups, and Help has a part on using it on a phone.",
  },
  {
    date: "2026-12-23",
    title: "More room for your day on a computer",
    body: "The capture field no longer takes a row at the top of every page. Create, or C, opens it as a card over the page you are on, and a click anywhere else puts it away. A first day still starts with the field in the page.",
  },
  {
    date: "2026-12-23",
    title: "Fewer buttons on a phone",
    body: "Rows in the Inbox, Due, Lists, Done and the Day's list no longer carry a menu button on a phone: swipe a row, or press and hold it for everything else. Areas in Settings, a new goal and Search show less until you need it.",
  },
  {
    date: "2026-12-23",
    title: "A calendar header made for a phone",
    body: "On a phone, Day, Week, Month and Year sit in one switch at the top, and the date stays in sight while the hours scroll. The Day has its week under the date: tap a day to go to it, or swipe the row for another week. The bottom bar is now Calendar, Inbox, Due, Notes and More.",
  },
  {
    date: "2026-12-23",
    title: "Create opens a card on a phone",
    body: "The plus button opens a card at the top of the screen on every page, with the keyboard ready, so the capture field no longer takes room on each page. Focus is now for wider screens only.",
  },
  {
    date: "2026-12-22",
    title: "Swipe between months on a phone",
    body: "On a phone, a swipe across the Month goes to the month before or after, as it already does between days on the Day and the Week. The month follows your finger and the next one slides in from that side.",
  },
  {
    date: "2026-12-22",
    title: "Smoother between Day, Week, Month and Year",
    body: "Switching between the Day, the Week, the Month and the Year now zooms out to the wider view and in to the narrower one, as a phone's calendar does. On a phone the bottom bar stays still while the page changes, and the Month and the Year load as the More sheet opens, so they arrive drawn.",
  },
  {
    date: "2026-12-22",
    title: "Rounder Day and Search on a phone",
    body: "In the Day's list on a phone, what is next sits in a soft card instead of a box. Search has a round button and a softer field.",
  },
  {
    date: "2026-12-22",
    title: "A softer capture line",
    body: "As you type, what Axiis understood, such as Friday, 3:00 PM, #math, shows as a soft rounded tag under the box, and the choices after a paste are round buttons.",
  },
  {
    date: "2026-12-22",
    title: "More of the Day on a phone",
    body: "On a phone the Day no longer repeats its date under the header, so the hours start higher. The Any time switch is the size and shape of an iPhone's, and turns the accent colour when on.",
  },
  {
    date: "2026-12-22",
    title: "Softer forms",
    body: "Buttons such as Add area, Add goal and Set term are filled and round, like the rest of the app, and text boxes have softer corners. In an item's details, Estimate is a chip like Task and Area above it.",
  },
  {
    date: "2026-12-22",
    title: "A cleaner top line on a phone",
    body: "The line at the top of a phone page, with the search button, stays clear while the page's big title shows, and turns to frosted glass with the small title only once the big one has scrolled away, so it never shows as an empty bar. Settings' section tabs fade at the edge to show there are more.",
  },
  {
    date: "2026-12-22",
    title: "Tidier on a phone",
    body: "On a phone, the Day's Focus button matches the switch beside it, Due no longer lists Today and Tomorrow under each item (swipe or the dots menu still plan it), and the Weekly review's buttons are round like the rest. Short event names in a narrow Week column break between words, not inside them.",
  },
  {
    date: "2026-12-22",
    title: "Softer menus, quicker choices",
    body: "Click an item on the calendar and Mark done and Open details come first, side by side. Menus and sheets have rounder corners and quieter buttons. More opens straight to your places and areas. On a phone, Year opens on this month, and Done and Lists fit more on the screen. Pages hold still as they load, with no sideways shift on a wide screen and no Week that closes up on a phone.",
  },
  {
    date: "2026-12-22",
    title: "Less on every page",
    body: "On a phone, lists fit more on the screen and the Guide moves into More. New note sits beside the title. Pages with nothing on them yet say what they are for. On a computer, a page starts loading when you point at its name, so it opens sooner.",
  },
  {
    date: "2026-12-22",
    title: "A calmer look on every screen",
    body: "Tasks have a round tick everywhere, and events a short bar. The side panel starts with one switch for Day, Week, Month and Year and fits without scrolling. Titles sit in the same place on every calendar page.",
  },
  {
    date: "2026-12-22",
    title: "New tasks show at once after a step to another day",
    body: "A task added after stepping or swiping to another day was saved, but did not show until the page was opened again. It shows straight away now.",
  },
  {
    date: "2026-12-22",
    title: "Tabs that are ready when you tap",
    body: "On a phone, Day, Week, Inbox and Due open at once instead of loading first. The bar floats over the page with + beside it, tasks have a round tick, and the calendar uses the whole width.",
  },
  {
    date: "2026-12-21",
    title: "An opening screen on iPhone",
    body: "Axiis opens on its mark instead of a blank screen. If it is already on your Home Screen, remove it and add it again from Safari to see this.",
  },
  {
    date: "2026-12-21",
    title: "Swipe between days",
    body: "On a phone, swipe left or right across the day to go to the next or the one before. On the Week it moves three days.",
  },
  {
    date: "2026-12-21",
    title: "More at home on an iPhone",
    body: "Pull a sheet down to close it. Pages open with their own title at the top, tabs switch at once, and tapping the tab you are on goes back to the top.",
  },
  {
    date: "2026-12-21",
    title: "A roomier phone layout",
    body: "A + button in reach of your thumb, every page at the top of More, one bar at the top instead of two, and less empty space.",
  },
  {
    date: "2026-12-21",
    title: "Pages keep to the screen on an iPhone",
    body: "Tapping a text box no longer zooms the page in and leaves it wider than the screen.",
  },
  {
    date: "2026-12-21",
    title: "Minutes mean minutes",
    body: "\"Call Sam in 12 minutes\" at 11:30 now lands at 11:42 instead of the next quarter hour. Hours still go up to the quarter hour.",
  },
  {
    date: "2026-12-15",
    title: "Reminders on your phone",
    body: "Turn them on in Settings, Reminders, on each phone or browser you use. Ten minutes before a class or timed item you get its name and time, and at 8:00 one message with what is due today and tomorrow. On an iPhone, add Axiis to the Home Screen first.",
  },
  {
    date: "2026-12-14",
    title: "A warning before unsaved changes are lost",
    body: "If you close or reload the page while a change is still being saved, the browser now asks you first. Before, a second quick change could be lost without a word.",
  },
  {
    date: "2026-12-14",
    title: "Choose an accent and a paper",
    body: "Settings, Display now offers four accents for now and focus, and three papers, Chalk, Cream and Grey, each with a night side. Compact also tightens calendar blocks. The choice is kept on this device and shows from the first moment a page opens.",
  },
  {
    date: "2026-12-08",
    title: "A year at a glance",
    body: "Year, under Day, Week and Month in the side panel (or Y), shows twelve small months with each day shaded by how much is planned on it, your term and its breaks, and the days of your countdowns and goals. Choose a day or a month to open it.",
  },
  {
    date: "2026-12-08",
    title: "Coursework for each class",
    body: "Link a task, checklist or note to a class from its details, and each class has its own page: when it meets next, its open work soonest due first, what is done and its notes. Mark a dated task as an exam and it counts down on Today.",
  },
  {
    date: "2026-12-07",
    title: "Goals",
    body: "A goal is something bigger than a task, such as finishing a thesis. Make one under Goals, link tasks, checklists and notes to it from their details, and see \"7 of 12 done\" at a glance. A goal can be completed, archived and restored.",
  },
  {
    date: "2026-12-07",
    title: "Countdowns",
    body: "Pin a task, checklist or event that has a date, from its details or its More menu, and Today shows the nearest few with the days left. The Countdowns page lists them all, and a day that has gone leaves Today quietly.",
  },
  {
    date: "2026-12-07",
    title: "A class timetable",
    body: "Set your term once, add each class with its weekdays, times and room, and mark the breaks. Classes fill the Day, Week and Month until the term ends and skip the breaks. Changing a class changes every week of it.",
  },
  {
    date: "2026-12-03",
    title: "Pickers in the details, and areas made in place",
    body: "Type, Area, Estimate and Repeat in an item's details now open small menus that work by keyboard too. From the Area menu, New area… makes an area with the next free colour and files the item in it, and Change colour recolours the area it is in.",
  },
  {
    date: "2026-12-03",
    title: "A smaller Next up",
    body: "Next up is a small label over one compact row: the done tick, the title, then the due mark, area and time on the same line.",
  },
  {
    date: "2026-12-03",
    title: "Lately, for repeating tasks",
    body: "A repeating task's or checklist's details show its last 14 times as rings and dots, then how many in a row and how many in the last 30 days. A skipped time counts neither way.",
  },
  {
    date: "2026-12-03",
    title: "Templates",
    body: "Save a checklist, or a task with its subtasks, as a template from its menu or details, then make a fresh copy from the palette, from capture with /t and a name, or from Lists. Settings lists them to rename or delete.",
  },
  {
    date: "2026-12-03",
    title: "Linked from",
    body: "An item's details and a note now list the notes and items that link to them. In a note, type [[ and a title to link a task or note, or to start a new note.",
  },
  {
    date: "2026-12-03",
    title: "Archive",
    body: "Put an area or a finished checklist away without deleting it. Archived things leave your days, lists and filters, Search still finds them, and Unarchive brings them back.",
  },
  {
    date: "2026-12-03",
    title: "A weekly review",
    body: "At /review, or G then R, six short steps go through what you finished, what is left over, the Inbox, what is due soon and the coming week.",
  },
  {
    date: "2026-12-03",
    title: "A calendar feed",
    body: "Settings can make a private link that Google Calendar, Apple Calendar or Outlook subscribe to, showing your planned items read-only. Make a new link or turn it off at any time.",
  },
  {
    date: "2026-12-03",
    title: "Estimates and a day's load",
    body: "Type ~30m or ~1h when capturing, or set an Estimate in the details. Each day then shows how much is planned and how much time is free, and says so quietly when a day holds more than it can.",
  },
  {
    date: "2026-12-03",
    title: "Show more in Search, and faster pages",
    body: "Search lists more than 30 results on request, best matches first. Today, Week, Month and Search load less code, and long titles show whole in Firefox and Safari.",
  },
  {
    date: "2026-12-01",
    title: "A time typed on another day's page plans for that day",
    body: "On the page for a day other than today, a line with a time and no day, such as “call Sam 13:30”, goes on the day you are looking at, and the line under the field names it. Today, tomorrow, weekdays and dates still count from today, and a line with no time still waits in the Inbox.",
  },
  {
    date: "2026-12-01",
    title: "Moves said once, and capture's preview on a clock-change day",
    body: "A screen reader hears a moved block once, in the note that offers Undo. On a day the clocks go forward, the capture preview shows the time the item is saved at, not one the clocks skip.",
  },
  {
    date: "2026-12-01",
    title: "Undo from the details, and skipped dates on every time",
    body: "Delete and Skip in an item's details now say what happened, with Undo, as a row's delete does. Each time a repeating item happens lists the series' other skipped dates, ready to restore, and G keys and palette places keep an area or tag filter.",
  },
  {
    date: "2026-12-01",
    title: "Times keep their length, and dates say their year",
    body: "Changing only the start time of an item in its details moves the end with it. A date in another year is said with its year when you capture or plan it, and deleting from the details puts focus on the next item.",
  },
  {
    date: "2026-12-01",
    title: "Copy as text, and due dates for many",
    body: "More on any row copies the item as a Markdown task line, with its due date and its lines, ready to paste elsewhere. With rows chosen, the bar can copy them all as one list, and Due sets or clears their due dates at once, with Undo.",
  },
  {
    date: "2026-12-01",
    title: "Notes save before you leave, and dates name their year",
    body: "A word typed in a note just before you click to another page is saved before that page opens. In the details panel, a date in another year names the year, and the Part of link shows the panel is busy while the parent opens.",
  },
  {
    date: "2026-11-28",
    title: "Due counts today",
    body: "The number beside Due now counts what is due today or earlier and not done, the same items the Week and the Month mark as due.",
  },
  {
    date: "2026-11-25",
    title: "The Month fills the window, and tray lines open their item",
    body: "On a computer the Month fills the window and each day shows as many items as fit, then a count of the rest. In the Windows app, a line for one of today's items in the tray opens that item.",
  },
  {
    date: "2026-11-19",
    title: "Actions in the palette, and the views joined up",
    body: "Ctrl or Cmd K acts on an item (mark done, plan, duplicate, delete and more) and changes display settings. Add a note makes a linked note in one step. On the Month a plus adds to a day, Done offers Plan again, and the Week and the Month show what is left over from earlier days.",
  },
  {
    date: "2026-11-17",
    title: "Your own order",
    body: "Subtasks, checklist lines and lists keep the order you give them, by dragging or with Alt and the arrow keys.",
  },
  {
    date: "2026-11-16",
    title: "A time grid and a side panel",
    body: "The Day and the Week are a time grid: hours down the page, days as columns, blocks tinted with their area's colour and a line for now. A side panel holds Create, a small month, a tick for each area, and Day, Week and Month, which replace the switch at the top of each view.",
  },
  {
    date: "2026-11-16",
    title: "More capture words and custom repeats",
    body: "Capture reads next week, this weekend, tonight and in 2 hours. A repeat can be every few days, weeks, months or years, or a day such as the second Tuesday of each month.",
  },
  {
    date: "2026-11-14",
    title: "Done, Help, print and share",
    body: "A Done page lists what you finished, day by day, and unticking an item there reopens it. This Help page and changelog are public. Today, Week, a list and a note print cleanly. On a phone or computer where Axiis is installed, it appears in the share menu, and Capture, Today and Inbox are one press away on its icon.",
  },
  {
    date: "2026-11-11",
    title: "Notes with lists and links save again",
    body: "A note holding a numbered list, a checklist or a link could fail to save. It saves now. Saved copies of pages are removed after seven days, even if you do not open them again.",
  },
  {
    date: "2026-11-10",
    title: "Reminders, repeats in capture and more control over tags",
    body: "The Windows app reminds you before each timed item, and its tray holds a list for today. Capture reads a repeat in one step, such as every tuesday 7:30am to 9am gym. Tags can be merged, G then H goes to Tags, and Settings sets which day the week starts and which page opens first.",
  },
  {
    date: "2026-11-09",
    title: "Axiis for Windows",
    body: "A desktop app that loads Axiis in its own window, with an item opening in a window of its own and a list for today in the tray.",
  },
  {
    date: "2026-11-08",
    title: "Capture with no connection, and pages kept for reading",
    body: "A capture typed offline waits on the device and is sent when the connection returns. Pages you looked at lately stay readable offline for seven days, marked as saved copies.",
  },
  {
    date: "2026-10-27",
    title: "Actions on every row",
    body: "Each row has a right-click menu and row keys to plan it, set its area and tags, duplicate it or delete it, and a deleted item can be taken back with Undo.",
  },
  {
    date: "2026-10-24",
    title: "A new public site",
    body: "The landing page was redrawn with a sample day that runs, in light and dark.",
  },
  {
    date: "2026-10-23",
    title: "Show one area or one tag",
    body: "Choose an area or a tag and Today, Week, Month, Inbox, Due, Lists and Notes narrow to it. The choice stays as you move between them.",
  },
  {
    date: "2026-10-15",
    title: "Month, area colours and the clock you prefer",
    body: "A Month view with drag to move, a colour for each area and tag, and a 12-hour or 24-hour clock.",
  },
  {
    date: "2026-10-10",
    title: "Due, left over, and a compact density",
    body: "A Due page lists deadlines soonest first, items left from earlier days wait below Today, and Settings offers a compact density.",
  },
  {
    date: "2026-10-07",
    title: "Capture reads plain English",
    body: "Type a day, a time, a length or tags into the capture field, as in dentist tomorrow 9:00 #health, and the item lands where you meant.",
  },
  {
    date: "2026-10-06",
    title: "Repeating tasks, the palette, Inbox, Lists and tags",
    body: "Tasks can repeat on a rule and be changed for one day. Ctrl or Cmd K opens a palette to jump, search or capture. The Inbox holds what has no day yet, Lists show checklists and how far along each is, and tags have a page each.",
  },
];

/** `2026-11-14` as "14 November 2026". */
export function changelogDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}
