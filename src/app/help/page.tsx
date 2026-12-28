import type { Metadata } from "next";
import Link from "next/link";
import { Cap, InfoPage } from "@/components/public/info";
import { ContactEmail } from "@/components/public/legal";
import { PLACES } from "@/components/shell/places";
import { CAPTURE_WORDS, KINDS, STATES, WORDS } from "@/features/palette/guide-content";
import { chordCaps, SHORTCUTS } from "@/features/palette/shortcut-table";
import type { Chord } from "@/features/palette/shortcuts";

export const metadata: Metadata = {
  title: "Help",
  description: "How Axiis works: capture words, keys, views, working offline, the desktop app, and exporting or deleting your data.",
  alternates: { canonical: "/help" },
};

const CONTENTS = [
  { id: "capture", name: "Capture words" },
  { id: "views", name: "Views" },
  { id: "phone", name: "On a phone" },
  { id: "marks", name: "What you see" },
  { id: "keys", name: "Keys" },
  { id: "print", name: "Printing" },
  { id: "offline", name: "Offline" },
  { id: "desktop", name: "Desktop app" },
  { id: "install", name: "Install and share" },
  { id: "data", name: "Export and delete" },
  { id: "contact", name: "Write to us" },
];

const REPEATS: [string, string][] = [
  ["daily, weekdays, weekends", "at the start or end of a line: “daily 7am walk”"],
  ["every tuesday", "weekly on the days named: “every tuesday 7:30am to 9am gym”"],
];

function Chords({ chords, then }: { chords: Chord[]; then?: Chord }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {chords.map((chord, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-ink-3">or</span>}
          {chordCaps(chord, false).map((cap) => (
            <Cap key={cap}>{cap}</Cap>
          ))}
          {then && (
            <>
              <span className="text-ink-3">then</span>
              {chordCaps(then, false).map((cap) => (
                <Cap key={cap}>{cap}</Cap>
              ))}
            </>
          )}
        </span>
      ))}
    </span>
  );
}

const term = "text-[14px] font-medium text-ink";
const def = "mb-2 text-[14px] text-ink-2 min-[520px]:mb-0";
const grid = "mt-3 grid gap-x-5 gap-y-2 min-[520px]:grid-cols-[11rem_minmax(0,1fr)]";

export default function HelpPage() {
  return (
    <InfoPage title="Help" lead="What Axiis does and how to ask it, in one page. The changelog lists what has changed.">
      <nav aria-label="On this page">
        <ul>
          {CONTENTS.map((c) => (
            <li key={c.id}>
              <a href={`#${c.id}`}>{c.name}</a>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="capture">
        <h2 id="capture">Capture words</h2>
        <p>
          Press <Cap>C</Cap> or Create on any page and a card opens to write something down. Put a day, a time or tags at the start or end of the line,
          and Axiis files it where you meant: <code>dentist tomorrow 9:00 #health</code>. A preview under the field shows what
          it understood before you save. Nothing is saved until you press Enter.
        </p>
        <dl className={grid}>
          {CAPTURE_WORDS.map(([name, words]) => (
            <div key={name} className="contents">
              <dt className={term}>{name}</dt>
              <dd className={def}>{words}</dd>
            </div>
          ))}
          <div className="contents">
            <dt className={term}>Tags</dt>
            <dd className={def}>a word with a hash, such as #health or #errands</dd>
          </div>
          {REPEATS.map(([name, words]) => (
            <div key={name} className="contents">
              <dt className={term}>{name}</dt>
              <dd className={def}>{words}</dd>
            </div>
          ))}
        </dl>
        <p>With no day, an item goes to the Inbox, where nothing is late. Plan it for a day when you are ready.</p>
      </section>

      <section aria-labelledby="views">
        <h2 id="views">Views</h2>
        <p>
          One set of items, seen several ways. The Day shows a time grid, with the hours down the page, or a plain list. The
          Week is the same grid, seven days side by side, or three on a narrow screen. The Month shows every day of the
          month, and the Year twelve small ones. The side panel switches between them, and its small month jumps to any day.
        </p>
        <p>
          Each area has a colour, which fills its items&rsquo; blocks on the Day and the Week; a new area takes the next
          colour no other area has. An item&rsquo;s Area chip, in its details, files it; New area… there makes one with a
          name and a colour, and Change colour recolours the one it is in. Untick an area in the side panel to hide its
          items on every view; press <Cap>A</Cap> then its number to see that area alone. Each tag has a page of its own.
          Ctrl K also offers item actions, such as Copy as text, and display settings such as theme and density.
        </p>
        <dl className={grid}>
          {PLACES.map((p) => (
            <div key={p.id} className="contents">
              <dt className={term}>{p.label}</dt>
              <dd className={def}>
                {p.hint}.{p.go && <> G then <Cap>{p.go.toUpperCase()}</Cap> goes there.</>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="phone">
        <h2 id="phone">On a phone</h2>
        <ul>
          <li>
            <strong>Getting around.</strong> The bar at the bottom holds the calendar, the Inbox, Due and Notes; More has
            the rest. On the calendar, the switch at the top goes between Day, Week, Month and Year, and the plus opens the
            card to write something down.
          </li>
          <li>
            <strong>Days and months.</strong> On the Day, tap a date along the top, or swipe the dates for another week.
            Swipe the page itself for the next or previous day; on the Month it goes a month at a time.
          </li>
          <li>
            <strong>Rows.</strong> In a list, swipe a row right to tick it and left to plan or delete it. Press and hold a
            row for everything else.
          </li>
          <li>
            <strong>Home Screen.</strong> On an iPhone, open Axiis in Safari and choose Share, then Add to Home Screen. It
            opens like an app from there, and that is also what lets it send reminders, which you turn on in Settings.
          </li>
        </ul>
      </section>

      <section aria-labelledby="marks">
        <h2 id="marks">What you see</h2>
        <p>An item&rsquo;s mark says what it is and where it stands, by its shape and not by colour alone.</p>
        <dl className={grid}>
          {KINDS.map((k) => (
            <div key={k.type} className="contents">
              <dt className={term}>{k.term}</dt>
              <dd className={def}>{k.says}</dd>
            </div>
          ))}
          {STATES.map((s) => (
            <div key={s.state} className="contents">
              <dt className={term}>{s.term}</dt>
              <dd className={def}>{s.says}</dd>
            </div>
          ))}
          {WORDS.map(([name, says]) => (
            <div key={name} className="contents">
              <dt className={term}>{name}</dt>
              <dd className={def}>{says}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="keys">
        <h2 id="keys">Keys</h2>
        <p>
          The same list is in the app: press <Cap>?</Cap>. On a Mac, read Ctrl as <Cap>⌘</Cap>.
        </p>
        {SHORTCUTS.map((group, g) => (
          <div key={group.where} role="group" aria-labelledby={`keys-${g}`}>
            <h3 id={`keys-${g}`} className="mt-6 text-[13px] font-semibold text-ink-3">
              {group.where}
            </h3>
            <dl className={grid}>
              {group.shortcuts.map((s) => (
                <div key={`${s.handler}-${s.does}`} className="contents">
                  <dt className={term}>
                    <Chords chords={s.chords} then={s.then} />
                  </dt>
                  <dd className={def}>{s.does}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>

      <section aria-labelledby="print">
        <h2 id="print">Printing</h2>
        <p>
          Use your browser&rsquo;s Print on a day, the Week, Done, a list or a note. The page prints as ink on white,
          without the side panel or buttons. On Done, each day starts a new page.
        </p>
      </section>

      <section aria-labelledby="offline">
        <h2 id="offline">Offline</h2>
        <ul>
          <li>
            <strong>Capture works with no connection.</strong> The line waits on your device, marked as saved there, and is
            sent when you are back online. It is read then, with the clock of the moment you typed it, so &ldquo;tomorrow&rdquo;
            means the day you meant. At most 200 lines wait, and ones older than 30 days are removed.
          </li>
          <li>
            <strong>Pages you looked at lately stay readable.</strong> Day, Week, Month, Due, Done, Inbox, lists, notes, tags
            and search open from a saved copy for up to seven days, marked as saved. Other changes need a connection, and Axiis says
            so rather than losing them.
          </li>
          <li>
            <strong>Signing out clears the saved pages</strong> from the device. Captures still waiting stay for you, and are
            sent when you sign in again.
          </li>
        </ul>
      </section>

      <section aria-labelledby="desktop">
        <h2 id="desktop">Desktop app</h2>
        <p>
          Axiis also runs as a Windows app. It shows the same Axiis in its own window, can open an item in a window of its own,
          and keeps today&rsquo;s items in the tray, where a line opens that item. While it runs there it reminds you ten
          minutes before each timed item; Settings turns reminders off. Get it from the{" "}
          <a href="https://github.com/MikhosCedric/axiis/releases/latest">releases page</a>. The installer is not signed yet, so
          Windows may ask you to confirm before it runs.
        </p>
      </section>

      <section aria-labelledby="install">
        <h2 id="install">Install and share</h2>
        <p>
          In a browser that offers it, install Axiis from the address bar or the share menu and it opens like an app. Once
          installed, its icon offers Capture, Today and Inbox directly, and Axiis appears in the share menu: share a page or
          some text to it and the capture field opens with that text filled in. It is never saved until you press Enter.
        </p>
        <p>
          On a Mac with macOS Sonoma or later, open Axiis in Safari and choose File, then Add to Dock. In Chrome or Edge, use
          the install icon in the address bar. Either way Axiis gets its own window and icon, and stays up to date by itself.
        </p>
      </section>

      <section aria-labelledby="data">
        <h2 id="data">Export and delete</h2>
        <ul>
          <li>
            <strong>Export.</strong> Settings, under Your data, downloads one JSON file with every item, note, checklist, area,
            tag and link, deleted ones included. Times are in UTC.
          </li>
          <li>
            <strong>Restore from a file.</strong> In the same place, choose an exported file and Axiis says what it would
            add, then adds only what is missing. What you have stays as it is, and what was already deleted when the file
            was made stays out. It works in another account too. A large file takes a few minutes.
          </li>
          <li>
            <strong>Recently deleted.</strong> A deleted item waits there for 30 days and can be restored. After that it is
            removed for good.
          </li>
          <li>
            <strong>Delete your account.</strong> Settings asks you to type a phrase, then waits 14 days before deleting
            anything. Until then you can sign in as usual and undo it.
          </li>
        </ul>
        <p>
          More in the <Link href="/privacy">privacy page</Link>. To go back to your day, <Link href="/today">open Today</Link>.
        </p>
      </section>

      <section aria-labelledby="contact">
        <h2 id="contact">Write to us</h2>
        <p>
          Something not working, or an idea? Write to <ContactEmail />. Say what you did, what happened, and whether you
          were on a phone, a computer or the desktop app.
        </p>
      </section>
    </InfoPage>
  );
}
