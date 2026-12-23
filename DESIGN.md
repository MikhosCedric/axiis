---
name: Axiis
description: Tasks and time on one page, drawn as a score on chalk-white paper.
colors:
  music-paper: "#efeee8"
  rail-paper: "#e5e4dc"
  sheet: "#fcfcf9"
  engraving-ink: "#14151b"
  ink-secondary: "#44454e"
  ink-quiet: "#5a5c66"
  hairline: "rgba(20, 21, 27, 0.26)"
  hairline-soft: "rgba(20, 21, 27, 0.1)"
  field-stroke: "rgba(20, 21, 27, 0.55)"
  verdigris: "#066a5b"
  verdigris-wash: "rgba(6, 106, 91, 0.12)"
  hover-tint: "rgba(20, 21, 27, 0.055)"
  press-tint: "rgba(20, 21, 27, 0.1)"
  density-1: "rgba(20, 21, 27, 0.07)"
  density-2: "rgba(20, 21, 27, 0.14)"
  density-3: "rgba(20, 21, 27, 0.24)"
  density-4: "rgba(20, 21, 27, 0.36)"
  on-verdigris: "#fcfcf9"
  scrim: "rgb(8 7 10 / 0.48)"
  night-paper: "#111218"
  night-rail: "#0b0c10"
  night-sheet: "#1b1c24"
  night-ink: "#ecebe6"
  night-ink-secondary: "#bcbcb6"
  night-ink-quiet: "#9b9b96"
  night-hairline: "rgba(236, 235, 230, 0.3)"
  night-hairline-soft: "rgba(236, 235, 230, 0.11)"
  night-field-stroke: "rgba(236, 235, 230, 0.5)"
  night-verdigris: "#47d3b8"
  night-verdigris-wash: "rgba(71, 211, 184, 0.16)"
  night-hover-tint: "rgba(236, 235, 230, 0.07)"
  night-press-tint: "rgba(236, 235, 230, 0.12)"
  night-density-1: "rgba(236, 235, 230, 0.09)"
  night-density-2: "rgba(236, 235, 230, 0.16)"
  night-density-3: "rgba(236, 235, 230, 0.25)"
  night-density-4: "rgba(236, 235, 230, 0.34)"
  on-night-verdigris: "#0b1f1b"
typography:
  display:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 1.4rem + 5.2vw, 8rem), from 900px min(8rem, (100vw - 2 * gutter) / 12.6, 17svh)"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(30px, 3.4vw, 46px)"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  headline-public:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1.1rem + 1.9vw, 3.25rem)"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.015em"
  headline-legal:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(2.2rem, 1.6rem + 2.4vw, 3.25rem)"
    fontWeight: 500
    lineHeight: 1.08
  title-large:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1.2
  title:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.25
  staff-name:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.2
  staff-name-wide:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 500
    lineHeight: 1.2
  lead:
    fontFamily: "Hanken Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  reading:
    fontFamily: "Hanken Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.65
  body-large:
    fontFamily: "Hanken Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.88em"
    fontWeight: 400
  body:
    fontFamily: "Hanken Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Hanken Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 20px
  caption:
    fontFamily: "Hanken Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1
    fontFeature: "tnum"
  overline:
    fontFamily: "Hanken Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    letterSpacing: "0.06em"
rounded:
  hairline: "2px"
  focus: "3px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  dialog: "12px"
  card: "18px"
  pill: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "14": "56px"
  "24": "96px"
  "32": "128px"
  hour: "76px"
  grid-hour: "52px"
  staff-line: "6px"
components:
  button-primary-public:
    backgroundColor: "{colors.verdigris}"
    textColor: "{colors.on-verdigris}"
    rounded: "{rounded.pill}"
    padding: "12px 20px"
    height: "48px"
  button-quiet-public:
    textColor: "{colors.engraving-ink}"
    rounded: "{rounded.pill}"
    padding: "12px 20px"
    height: "48px"
  button-ink:
    backgroundColor: "{colors.engraving-ink}"
    textColor: "{colors.music-paper}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-outline:
    textColor: "{colors.engraving-ink}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-pill:
    backgroundColor: "{colors.hover-tint}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
  button-pill-pressed:
    backgroundColor: "{colors.engraving-ink}"
    textColor: "{colors.music-paper}"
    rounded: "{rounded.pill}"
  button-icon:
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.md}"
    size: "32px"
  input-capture:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.engraving-ink}"
    rounded: "{rounded.lg}"
    padding: "10px 40px 10px 14px"
  chip-item:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.engraving-ink}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  nav-link:
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.md}"
    padding: "8px"
  nav-link-current:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.engraving-ink}"
    rounded: "{rounded.md}"
    padding: "8px"
  now-flag:
    backgroundColor: "{colors.verdigris}"
    textColor: "{colors.on-verdigris}"
    rounded: "{rounded.sm}"
    padding: "4px 6px"
  card-surface:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.card}"
    padding: "6px 12px"
  dialog-palette:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.engraving-ink}"
    rounded: "{rounded.dialog}"
    width: "min(560px, calc(100vw - 32px))"
---

# Design System: Axiis

## Overview

**Creative North Star: "The Day as a Printed Score"**

Axiis began by drawing a day the way an engraver sets a page of chamber music: each area a staff of ruled lines, items as beams whose line form, not a colour, says where they stand: dashed while planned, solid while happening, hollow once done, and one verdigris playhead for now. Since ADR-0004 the planning views in the app are a calendar: a vertical time grid, hours down and days across, with each item a soft block tinted by its area. The printed-score world is still the paper, the hairlines, the type and the voice, and its line forms live on as the small state mark inside every block and as the done tick. The horizontal Score itself is retired; the public landing page draws the calendar too.

The surface is chalk-white paper in light and a deep ink-blue night in dark, both on one set of shared tokens, each declared once as `light-dark(day, night)`. Depth comes from hairlines and tonal paper steps; cards take one soft Raise, and a heavier shadow is kept for what floats. Type pairs Bricolage Grotesque, a characterful grotesque with an optical-size axis, for headings, staff names and the wordmark, with Hanken Grotesk for everything a hand operates. The interface is quiet by default and spacious, and its one loud moment is the colour of now.

This is the incumbent system as shipped in `src/app/globals.css`, `src/features/**` and `src/components/**`, extracted from code. It rejects the blank-canvas SaaS look, blue or purple gradients, guilt badges and per-type colour coding.

**Key Characteristics:**
- One hour axis shared by every area, read left to right.
- State is drawn by the mark's fill and check; colour is reserved.
- Verdigris appears only for now, a drag target, the focused or selected thing, and the one public call to start (Start with today).
- Engraved hairlines and paper tones carry structure; shadows are rare and functional.
- The display face for what you read, Hanken Grotesk for what you operate, tabular figures for every time and count.

## Colors

A two-ink, one-pigment palette: warm paper, near-black ink in three strengths, and a single verdigris that is spent sparingly.

### Primary
- **Verdigris** (`verdigris`, dark `night-verdigris`): the colour of now. It fills the playhead line, the clock flag on the hour axis and the live beam. It also draws the drag ghost (dashed outline over its wash), the selected-label underline, the focus ring, the caret, text selection, and the landing page's Start with today button.
- **Verdigris Wash** (`verdigris-wash`): a 12% tint (16% in dark) for a drop target under a drag, a row picked for a bulk action (`data-picked`, with a 1.5px Verdigris inner edge), a selected Month mark, and the active palette option. Never hover. A selected row in a list (`row-selected`) takes Press Tint, not the wash.

### Neutral
- **Music Paper** (`music-paper` / `night-paper`): the page ground, also written into the browser theme colour and the manifest through `src/lib/theme-colors.ts`.
- **Rail Paper** (`rail-paper` / `night-rail`): one step darker, used for the nav rail and the public header's hover. At night it is the darkest tone (`#0b0c10`), so the rail reads as recessed.
- **Sheet** (`sheet` / `night-sheet`): one step lighter, for raised writing surfaces: the capture input, chips, the detail panel, the palette dialog, the current rail item, and the inner fill of a done glyph's head. At night it is the lightest ground (`#1b1c24`), so a raised thing is lighter, as it would be under a lamp.
- **Engraving Ink** (`engraving-ink` / `night-ink`): primary text, planned beams, the current nav item's fill and the ink button.
- **Ink Secondary** (`ink-secondary`): supporting text, quiet control labels.
- **Ink Quiet** (`ink-quiet`): metadata, hour numerals, placeholders, done items and their glyphs.
- **Hairline** (`hairline`): staff borders, section rules, outlined buttons and chips at rest.
- **Hairline Soft** (`hairline-soft`): the five staff lines, the faint hour gridlines inside a staff, and row separators.
- **Hover Tint** (`hover-tint`, token `--hover`, utility `bg-hover`): 5.5% ink (7% paper in dark) under every quiet control a pointer rests on: rail links, outline and text buttons, icon buttons, rows that open. A resting pointer never puts verdigris on screen.
- **Press Tint** (`press-tint`, `--press`, `active:bg-press`): 10% ink (12% paper in dark) while the same control is held down, so a press answers before the page does.
- **Density** (`density-1` to `density-4`, night `night-density-1` to `-4`): four steps of plain ink (7, 14, 24 and 36% by day; 9, 16, 25 and 34% at night) used only by the Year to say how full a day is (see The Year). Never an area's colour or a warning hue.
- **Field Stroke** (`field-stroke`): input borders and the hover border of chips and quiet public buttons. It is the only stroke strong enough to mark a control boundary on its own.

### Colour for Areas and Tags
A person may give each area, and each tag, one colour from a fixed palette of twelve muted inks, or None. A new area starts on the next colour no live area wears, in picker order (`nextAreaColor` in `src/domain/area-color.ts`; once all twelve are worn, the one fewest wear), so each is told apart from the start, as a new calendar is; None stays a choice. Tags, and every area that existed before this, start as None.
- **Palette** (`--area-<name>` in `globals.css`, names in `src/domain/area-color.ts` in picker order, stored as the name in `areas.color` and `tags.color`), day / night: Clay `#964b2c` / `#d58464`, Terracotta `#9d653f` / `#db9f77`, Ochre `#9d752f` / `#e8bc78`, Mustard `#886a01` / `#c4a450`, Moss `#485320` / `#7a8753`, Sage `#6a816e` / `#acc5b0`, Slate `#597b99` / `#9bbfdf`, Indigo `#43589e` / `#7891dc`, Plum `#5c3861` / `#946d9a`, Mauve `#79576d` / `#b38ea6`, Rose `#7a444f` / `#b67b85`, Stone `#796e63` / `#b2a59a`. Warm to cool, then the neutral. Terracotta, Mustard, Indigo and Mauve joined the first eight in migration 0011; each new one was found by a search over OKLCH with the other colours fixed, its night side 0.19 lighter at the same chroma and hue.
- **What every colour is checked for** (`src/domain/area-color.test.ts`, computed, both themes): 3:1 on Rail Paper, Paper and Sheet (WCAG 1.4.11 for a mark; the dot is never text, so the 4.5:1 text ratio does not apply); at least 0.025 apart in OKLab from every other colour as seen, and as seen under protanopia, deuteranopia and tritanopia (Machado 2009); at least 0.08 from Verdigris; at least 0.095 from a reference alarm red and success green, so no colour reads as a status. The checks also hold the token list, the palette and both database checks to the same names in the same order.
- **Left out of the palette:** a teal and an olive. The only teal that stays apart from Sage and Slate sits 0.081 from Verdigris by day, too close to the colour of now; olive sat 0.081 from Verdigris by day and 0.032 from Moss.
- **Where it shows:** in two forms. **As a fill on the time grid:** a block or an any-time chip on the Day and the Week is washed with its area's colour (`--tint`, 24% of the colour over Sheet by day and 38% by night, which keeps Ink titles above 5.6:1 and the time, Ink at 86% over the wash, above 4.6:1 on every colour; 7% and 11% once done), under Ink text, so the words keep their contrast whatever the colour. An item with no area, or an area with None, takes a plain Ink wash (8% by day, 13% by night). The state mark inside the block is drawn in the colour mixed 55% toward Ink. The side panel's area ticks are boxes in the same colour: filled while the area shows, hollow while it is hidden. **As a small dot everywhere else** (`AreaMark`, 8px, 6px in a month cell and beside a tag, `src/components/area-mark.tsx`) beside the name: Month marks, the detail panel's Area field, a block's brief, rows in the List, Next up, Inbox, Due, Lists, Tags and Notes, and the filter chip; for a tag, its `#name` in a row's tag line, the detail panel's tag chips, the Tags index, the tag's own page and the filter chip. A done item's area dot is hollow, like its glyph. The colour never tints text and never replaces a line form: state is still said by the mark, not by the fill.
- **Never the only sign:** the dot is `aria-hidden` and always sits beside the name or inside a control named for it, and a block's name says its area in words ("Standup, Monday 9 November, 9:30 to 9:45, Work, planned"), so nothing is lost to someone who cannot tell the colours apart.
- **Picker:** Settings, Areas and Settings, Tags: the swatch button on each row opens a native radio group (None first, then the palette in order; `src/components/color-picker.tsx`). Arrow keys move and choose, the chosen swatch is ringed in Ink (the Ink-for-Selection Rule), focus keeps the global ring, and each swatch is 44px on touch. While two or more areas have no colour, Settings, Areas carries one quiet line on Sheet suggesting a colour, with Not now (cookie `colour-hint`).
- **No colour per item.** An item takes its area's colour and wears its tags' colours; it has no accent of its own. A per-item hue would be a third colour system beside areas and tags, would compete with the line forms for what state means, and would let colour stand for urgency (the "red task") that the voice rules out. The No-Type-Hue Rule stands for the same reason.

### Filters (colour as navigation)
An area or a tag narrows a page to what belongs to it. The filter lives in the address (`?area=<id>`, `?tag=<name>`, `src/features/filter/`), so Back, a reload and a shared link keep it.
- **Ways in:** the side panel's **Areas** are ticks, not links (see Navigation): unticking one hides that area's items in every view on this device (`hidden-areas` cookie, carried on every view's filter as `ViewFilter.hidden`). Pages say nothing about it: the unticked boxes in the side panel (the More sheet on a phone) are the record and the way back. Each area row has a More button (drawn on hover or focus, always under a finger; a right-click opens it too) with the swatch grid, which saves on each pick, Rename in the row, and Show only this. Narrowing to one area is still an address: A then 1 to 9 picks an area in the side panel's order, A then 0 shows all; the palette offers Show only <area> and Show all areas; a shared `?area=` link works, and shows that area even when it is unticked. A tag filter is reached by its address (`?tag=errands`) on Today and any day, the Week and the Inbox; elsewhere a tag's own page is its filter.
- **Which pages:** an area filter narrows Today and any day (only that area's staff is drawn), the Week, the Month (before a day's marks are capped, so "+2 more" counts only the area's), the Inbox, Due, Lists and the notes list. A tag filter narrows the pages that already read tags: days, the Week and the Inbox. Left over on Today narrows to the area and offers no Move all, since that would move what the filter hides; under a tag filter it is not shown.
- **Saying so:** under the title, "Showing only" and a chip per part (Sheet, Hairline, a full radius, the colour's dot, the name, and a 24px cross in Ink Quiet, 44px under a coarse pointer, named "Stop showing only Work"). Counts say what they count: the glance line reads "1 of 2 done in Work" and "5 open in Work", and the Inbox, Due and Lists summaries start "In Work:".
- **Kept while moving:** Today, the steps, the date jump, the side panel's Day, Week and Month and its small month, a Month day, a Week day's heading and the panel's place links keep the filter on the pages that can show it. An area id that is not one of the user's, or a tag name that cannot be one, is ignored, and the page is whole.

### Named Rules
**The One Declaration Rule.** Every colour token is declared once on `:root` as `light-dark(day, night)`, and `color-scheme` picks the side: `light dark` by default (the device decides), forced by `data-theme="light"` or `"dark"` from the theme cookie. A token never has a second dark block to keep in sync. `src/lib/theme-colors.test.ts` reads the paper token from that one declaration.

**The Tonal Depth Rule.** Depth is three tones, not lines or shadows: Rail Paper below the page, Music Paper the page, Sheet above it. At night the steps are wider than by day (recessed rail `#0b0c10`, page `#111218`, sheet `#1b1c24`), because a hairline carries less at night.

**The Now Rule.** Verdigris means now, a drag target, or the focused or selected thing. It never marks an item type, an area, a category or a success message. A screen with no now and nothing focused carries almost no verdigris.

**The Ink-for-Selection Rule.** The current navigation item is marked in ink (an ink tick on a raised sheet) and the active segment of a toggle is filled with ink, never verdigris. Place in the app is shown in ink; verdigris is kept for time and focus.

**The No-Type-Hue Rule.** PRODUCT.md allowed a small set of item-type hues. The shipped system uses none. Type is shown by glyph shape (see Components), so do not introduce type colours without revisiting that decision. The same holds for a colour per item: an item shows its area's and its tags' colours and has none of its own (Colour for Areas and Tags).

### Theme choices (accent, paper, density)
Settings, Display offers, per device, an accent, a paper and a density beside the light or dark theme (`src/components/shell/appearance.ts`, cookies `accent` and `paper`, read by the root layout into `data-accent` and `data-paper` on `<html>`, so the server HTML is already in the chosen look; the head script re-applies them to a page from the read cache).
- **Accents** (`--accent-<name>`, day / night): Verdigris `#066a5b` / `#47d3b8` (default), Cobalt `#263dcc` / `#26b6ff`, Violet `#773ac1` / `#b58bf9`, Magenta `#ab2368` / `#f379ad`. `--accent` is the chosen one; `--accent-wash` is mixed from it (12% by day, 16% by night), and each block sets its own `--on-accent`. The Now Rule holds for every accent: it is the colour of now, focus and a drop target, never an area's.
- **Papers** (a `data-paper` block re-declaring `--paper`, `--paper-2`, `--sheet`, `--bar`, `--bar-rail`): Chalk (default), Cream `#f3eee1` / `#15120d`, Grey `#eceef0` / `#131416`. Ink, Hairline and the area colours do not change. These five tokens, with `--accent` and `--on-accent`, are the one exception to the One Declaration Rule: each is re-declared only in its choice's block.
- **Checked** (`src/lib/theme-tokens.test.ts`, every accent on every paper, both themes): 4.5:1 on Rail Paper, Paper and Sheet; 3:1 over its own wash; 4.5:1 for On Accent on the accent; 0.08 OKLab from every area colour, 0.09 from a status red and green, 0.1 from each other. On each paper: the three inks 4.5:1, Field Stroke 3:1, area marks 3:1, Ink 5.6:1 on every area block.
- **Density** tokens: `--row-y` (list rows), `--block-y` (a calendar block's padding) and `--chip-gap` (between any-time chips). Compact tightens all three; an hour's height and the 24px chip stay.

## Typography

**Display Font:** Bricolage Grotesque (with system-ui, sans-serif), loaded through `next/font/google` with its `opsz` axis as `--font-bricolage`.
**Body Font:** Hanken Grotesk (with system-ui, -apple-system, Segoe UI, sans-serif) as `--font-hanken`.

**Character:** Bricolage Grotesque gives headings and names a printed, characterful voice that tightens at display sizes; Hanken Grotesk is neutral, compact and legible at 12 to 14px, where most of the app lives.

### Hierarchy
- **Display** (500, `--fs-display`, line-height 1, -0.03em, balanced, max 13ch on a phone): the landing page headline only, never past 8rem. From 900px it is two lines, "Your tasks and your time," then "on one page.", and its size is also held to `(100vw - 2 * gutter) / 12.6` so the first line (12.3em, measured when the face was Bricolage Grotesque; `landing.module.css` still carries that divisor) never wraps. "on one page." sits on a staff of five Hairlines drawn behind the words, so its descenders hang through the lines like notes.
- **Headline** (600, `clamp(30px, 3.4vw, 46px)`, 1.05, -0.03em): every app page title (Today's date, Week, Month, Year, Inbox, Due, Done, Lists, Goals, a goal, Notes, Tags, Countdowns, Timetable, a class, Weekly review, Search, Settings), always through the `headline` utility in `globals.css`, which also balances the lines. In a day's title the weekday is set in Ink Secondary, so the date leads ("Thursday 15 October"). Under every title sits one `page-summary` line (15px, 1.5, Ink Secondary). The note editor's title field is the one exception (3.2vw, 1.15), because it is a growing text field. The public pages use their own scale (Landing and motion on the public pages, The public type scale).
- **Title** (Bricolage Grotesque 500, 18px to 22px): section heads inside a page (the Inbox tray, Subtasks, Linked notes, Due's Past due, This week and Later at 18px), staff names (16px, 19px at rail width) and the wordmark (600, 20px to 22px, -0.01em).
- **Body** (Hanken 400, 14px, 1.45): the default for the app. Page subtitles under an app headline and public body copy step up to 15px at 1.6 (Body Large), the landing lead paragraph to 17px to 18px, held to 34ch to 36rem. Note bodies are set for reading at 16px, 1.65, 68ch.
- **Mono** (system monospace, 0.88em on Rail Paper with a soft hairline): inline code in notes only.
- **Label** (Hanken 500, 13px, 20px line): beam labels, secondary actions and helper copy; the most used size in the codebase. Live beam labels go to 700, done labels to 400 in Ink Quiet.
- **Caption** (Hanken 500 to 600, 12px, tabular): hour numerals, the now flag, open counts, `kbd` keys.
- **Overline** (Hanken 600, 12px, 0.06em, uppercase, Ink Quiet): the side panel's group headings (Tasks, Library), its Areas heading, and the Areas and Account headings in the phone's More sheet. Nowhere else.

### Named Rules
**The Tabular Time Rule.** Every `<time>`, clock, count and date numeral uses tabular figures (`font-variant-numeric: tabular-nums`, set globally on `time` and `.tabular`). Times never jitter as they change.

**The One Clock Rule.** Every time of day on screen is written by `src/lib/clock.ts` on the reader's Time format: the Score's axis and now flag, beams, the List, Week and Month marks, the detail panel's When and Time rows, Due, Lists, tag pages, notes' edited line, and capture's preview and status lines. 24-hour reads `09:30`, its axis hours `09`. 12-hour reads `9:30 AM`, its axis hours `9 AM` (midnight `12 AM`, noon `12 PM`), always with a no-break space before AM or PM, so a label never breaks and a 76px hour holds its label. The strings are built by hand, not by `Intl`, whose 12-hour spacing differs between ICU versions on the server and in browsers. Anything typed reads either clock: `9am`, `9:30 pm`, `9.30 p.m.`, `21:30`, `2130`.

**The Display Reads, Hanken Operates Rule.** Bricolage Grotesque is for names and headings a person reads. Buttons, inputs, labels and metadata are always Hanken Grotesk.

## Layout

The app is a two-column shell: a nav rail and a content column. At 760px and up (the `rail` breakpoint) the rail is a sticky, full-height column on Rail Paper with a hairline right edge. Below 760px it becomes a slim header and a bottom bar (see Navigation), and the areas move into the More sheet. On a wide window every page is centred at its own width, and its loading placeholder stands at that width and place (`SkeletonFrame`), so nothing moves sideways as the page lands.

The time grid is the organizing grid of the Day and the Week (`src/features/calendar/`). A 44px gutter (56px from 760px) holds the hour labels; each day is a column, one on the Day, seven on the Week and three on a narrow screen, where the Week's arrows step three days. The grid draws only the hours that matter: from an hour before the earliest planned thing (07:00 at the latest) to an hour after the last (22:00 at the earliest), with now counted as planned; an "Earlier hours" or "Later hours" row (28px) at either end opens it out to midnight, and a Day with nothing timed draws a short range around now. An hour is drawn as tall as fits the window, 44px to 88px (52px when there is nothing to fit to, `grid-layout.ts`); under 44px the grid scrolls instead. A Hairline Soft rule marks the hour and a fainter one the half; blocks snap to quarter hours. The day headings and the Any time row stay at the top while the hours scroll under them. The grid is one raised sheet, with the Inbox as a tray along its foot, outside what scrolls, so it is in reach of a drag from any hour. Items that overlap share a column's width side by side. On the landing's sample score the hours still run across (76px an hour), counted from the hour the visitor is in (`src/features/landing/live-day.ts`), and the window narrows instead of scrolling: two hours before now to four after under 640px, three to six, five to seven from 1000px, six to nine from 1600px, seven to eleven from 2200px and eight to twelve from 3000px.

A page head with day or week steps (Day/Week, Previous and Next, the date) is a `page-head`: the steps sit to the right of the title when the page column, a `page` container, is at least 56rem wide, and in one row under the summary otherwise, so they never stack into a tower beside a wrapped title. Under the head, the tool row (capture field, any view switch, the Guide) carries one status line under the field. The screen's own news (a move, a tick, a plan) shares that line with the capture's, through `CaptureField`'s `screenStatus`, so a page reserves one line of room for news, not two.

Spacing follows Tailwind's 4px scale. Controls use 8px and 12px gaps, sections inside a page are separated by 28px (`mt-7`), and public sections by one rhythm, `--section-y` (`clamp(4rem, 6vw, 7rem)`), on an 8px scale (`--sp-1` to `--sp-7`). Settings is one column below 1180px. From 1180px it is two: a sticky index of its parts (Areas, Tags, Templates, Display, Calendar feed, Desktop app, Your data and help; Templates, Calendar feed and Desktop app only where they apply) in an 11rem column on the left, and the sections on the right. Theme, Density and Time format sit together under Display; the rail's theme toggle changes the same setting. The public site sets its content in one column (`siteWrap`): the width between a gutter that grows with the window (`--gutter`, `clamp(16px, 4vw, 96px)`) up to `--content-max` (`clamp(1760px, 60vw, 2160px)`), centred; backgrounds and bands run the whole window, and prose is held to a measure (34ch to 72ch). See Landing and motion on the public pages for how the landing uses a wide screen. Density is spacious by default. Settings has a Compact choice that tightens list rows only: the rows of Inbox, Due, Lists, a tag's page and the Score's List view, through `--row-y` (cookie `density`, `data-density` on `<html>`). The Score's staves and the Week are the same in both. Time format is Auto, 12-hour or 24-hour (cookie `clock`). Auto follows the browser's language and region: the time-zone sync writes that clock into the cookie (`auto-12` or `auto-24`) and refreshes once, so the server and the browser always draw the same times. A first visit with no cookie is drawn on the 24-hour clock until that refresh.

## Elevation & Depth

Structure is drawn with hairlines and three paper tones (Rail Paper, Music Paper, Sheet). The Month stays flat, ruled paper; the time grid of the Day and the Week sits on one raised card, today's column a breath of Verdigris (3%) darker. Lists of items sit on raised cards (Raise, below), bars that stay put are glass, and a heavier shadow appears only where something genuinely floats above the page.

### Shadow Vocabulary
- **Float** (`--float`, utility `shadow-float`: `0 24px 56px -16px` and `0 2px 6px`, warm ink by day, near black at night): the command palette, the Guide, the More sheet and the rail's account menu (which has no backdrop); the dialogs sit over a `rgb(8 7 10 / 0.48)` backdrop.
- **Lift** (`--lift`, utility `shadow-lift`: `0 6px 18px`, ink by day, black at night): the floating copy of a chip while it is dragged off the staves or across the Week.
- **Raised tab** (`0 1px 2px` plus an inset Hairline Soft ring): the current rail item only.
- **Selected chip ring** (`box-shadow: inset 0 0 0 1px var(--accent)`): doubles a selected chip's border in verdigris; a state mark, not depth.

### Raised cards and bars (the polish round, `docs/ux-roadmap.md`)
- **Glow** (`--glow`, utility `ground`): the signed-in page's ground is Paper with a faint warm light at its head (a radial gradient, 5% white at most by day, 3.5% at night), so the ground is not one flat tone. **Edge** (`--edge`, `shadow-edge`): the detail panel standing at the page edge casts a soft shadow back onto the page. The Previous, Next and Today buttons are small raised pills (Sheet, Raise) that sink a pixel when pressed.
- **Raise** (`--raise`, `--highlight`, utility `surface`, Tailwind `shadow-raise`): a card a little off the page. Sheet with a 2% lighter head, a Hairline Soft edge, 18px corners (a selected row inside is inset 6px with 12px corners, so the two curves share a centre), a close soft shadow (`0 1px 2px`), a far faint one (`0 10px 28px -14px`), and an inset line of light along the top edge (white at 60% by day, 4.5% at night, where the sheet is already the lightest tone). Today's Next up, the List's Planned and Inbox groups, and the Week's Inbox tray are cards. The Score's staves and the Month's grid stay ruled paper: the score is printed, not stacked. The Inbox, Due, Lists and a tag's list are cards like the List, and the Week's grid is one card with hairline columns. What sits on a card reads its ground from `--card`, so a row's actions fade into Sheet and a selected or chosen row's wash mixes over Sheet.
- **Glass** (`--bar`, `--bar-rail`, utilities `glass`, `glass-rail`): a bar that stays on screen while the page moves under it, in the page's own tone at about 78%, with the page blurred 10px behind it (phase F cut it from 14px with a saturate: the tail of scroll frames was the cost, on a software compositor). Only bars: the phone's header (now sticky) and tab bar, and the sticky titles of Today and the Week. Never content, a card or a popover. Solid where the browser cannot blur or under `prefers-reduced-transparency`.
- **Large titles** (`TitleBar`, `src/components/shell/title-bar.tsx`): Today, any day and the Week keep their Headline title in the page; once it scrolls under the top, a 48px glass bar holds the same words in Bricolage Grotesque 17px at the top of the page column (on a phone, inside the header's line), its ground and words arriving together over `--dur-settle` (at once under reduced motion). The bar is `aria-hidden`, takes no focus and no room, and the Score's hour axis sticks under it.
- **Moving rows** (`MotionList`, `src/components/motion-list.tsx`, with `motionPlan` in `motion-plan.ts`): the List's groups, Next up, the Inbox, the Week's days and its tray. A row that changes place glides there (240ms, house curve), a new row fades in from 4px above (200ms), and a row that leaves (deleted, planned away, folded under Done once ticked) fades where it stood and shrinks to 98% (160ms, the exit curve) while the rows below close up. Positions are read once per render after React draws it, and only transform and opacity move. The first render and everything under reduced motion are still.
- **Press** (class `press`): a control gives to 97% while held (90ms) and springs back on release (`--ease-spring`, `--dur-spring`), only where motion is welcome. Opt-in, on controls (the Guide, Focus, the view switches, a row's actions), never on a title or a row.

### Named Rules
**The Lifted Sheet (public pages only).** On the signed-out landing, the hero's Score, each demo and the close are sheets of paper laid on the page: a Rule Soft edge, 6px corners (8px for the close and the night tiles), and a three-step ink shadow (`0 1px 1px`, then a near and a far one). The hero sheet has a darker Rail Paper sheet under it, set 0.5deg off square. A demo sheet shows the edge of a second sheet 6px below it and a turned-down top corner, sits over the edge of its movement's under sheet, and lifts 3px under a fine pointer while a deeper shadow fades in. The app keeps its flat paper.

**The Engraved Line Rule.** If a boundary is needed, draw a hairline. A double barline (`3px double` Hairline) closes the end of the day and the landing's story. The public footer opens on a final barline: a Hairline over a 3px Ink rule, the way a score ends. Never use a shadow to separate two things that sit on the same page.

## Shapes

Corners grow with the thing they hold. Controls and links use 6px (`rounded-md`), inputs and outlined buttons 8px, dialogs 12px, floating menus and popups 16px, raised cards (`surface`) and the palette 18px, a sheet's top corners 22px, the soft `pill` action a full radius, and `kbd` keys and the now flag 4px. Checklist glyph heads are 2px squares, task heads are circles, and area load bars are full pills. Staves, rules and the score itself have square corners: the page is ruled paper, not a stack of cards. A notice that sits on a page, such as Today's left-over strip, is a ruled section (a Hairline above and below, no fill, no corners), not a tinted box.

## Components

### Empty pages
`EmptyState` (`src/components/empty-state.tsx`): the place's own icon at 24px in a 56px Hover Tint disc, over one sentence at 15px on what lands here, centred, with a button only where one starts something. No box or dashed edge, and no summary line above saying the same.

### The mark
What stands before an item (`Glyph`, `glyph.module.css`): one drawing at every size, on a computer and a phone.
- **Planned:** a 1.5px ring in Ink Quiet, 20px as a done box (22px on a phone), 14px where it ticks nothing, 11px in a Month cell. In a calendar block it is 12px in the block's own colour; in the Month it wears the area's colour.
- **Live:** the ring in Verdigris with a light fill.
- **Done:** the ring filled, with a check over it, so state never rests on colour.
- **Type by shape, never colour:** a checklist's ring is a rounded square. An event that ticks nothing is a 4px bar, as calendars draw one.
- **The line form** (a head and a beam: dashed, solid, hollow) is the brand's drawing and stays on the landing page and sign-in (`<Glyph line>`), nowhere in the app.
- **Fixed or flexible:** an event's label gives its whole time ("16:00–17:00") on a beam and a Week row; a task gives its start. An open timed item whose end has passed adds "passed" in the clock's Ink Quiet, and its name says "passed" in the same place.
- **An item's name starts with what it draws** (WCAG 2.5.3, Label in Name). A beam, chip, Week row or Month mark is a button named by `src/features/today/item-name.ts`: first the words on it in the order drawn (title, count "2/5", time on the reader's clock, "passed", the due words, the area, the `#tags`), then what the drawing says without words ("ends 11:30", the area under a staff, the state, "repeats", "2 of 5 subtasks done", "tagged ..."). So a voice-control user who says what they see reaches the item. The pieces on screen are separated by real spaces, not only margins, so the text reads as words. A Month day cell is named by its content (an `sr-only` "Friday 9 October, 1 item" before its marks), since a name must hold the marks drawn inside it.
- **Completion:** the ring fills, its check springs in and the ring gives a little (420ms spring); at once under reduced motion.

### Blocks and the time grid
- **Block anatomy:** a 6px-cornered rectangle as tall as its duration, washed with its area's colour (see Colour for Areas and Tags), parted from a neighbour by a 1px Sheet edge. Inside, from the leading edge: the **state mark**, which is also the done tick (a 24px target holding a 12px line: dashed in the area's ink while planned, a solid 3.5px Verdigris bar while happening, a hollow 8px lozenge once done); then the title in 12.5px at 600; then, in the same ink mixed toward the wash, the time (the whole range where there is room, the start alone on a short block), the repeat mark, the subtask count and the due mark. A block of 50px or more stacks the time under the title; one under 34px keeps everything on one line: the title ends in an ellipsis, and the time and marks after it show only when they fit whole. A block is never drawn under 24px tall. Done fades the wash, sets the title in Ink Quiet at 500 and strikes it. Selected shows a 1.5px Ink inner edge. The bottom 7px (12px on coarse pointers) is the resize grip. An item that crosses midnight is drawn on both days with its corners squared where it continues.
- **Any-time chips:** the same anatomy at 24px tall, one line, in the row above the hours; the Inbox tray's chips are the same again, as wide as their words.
- **In brief:** a click on a block or a Month mark opens a small sheet beside it (`Floating`; a bottom sheet under 760px): the title, edited in place and never struck through, when, the area with its dot, Mark done (with the mark in it) beside Open details, This one or All of them on anything that repeats, date and time fields with Tomorrow, Next week and Move to Inbox, the Type and Area menus, then Duplicate, Copy as text and Delete (with Undo). Its buttons are Hover Tint capsules with no outline; only what can be typed in keeps a border. Focus lands on Mark done; Escape closes it and returns to the block. A double-click or Enter goes straight to the detail panel; Space opens the sheet.
- **Now:** a 2px Verdigris rule across today's column, under the blocks so it never strikes through a title, with a 10px dot where it starts and the time in Verdigris 700 in the gutter. Today's heading sets its date in Verdigris over a short solid line, the live line form.
- **Drag ghost and new slot:** a 1.5px dashed Verdigris outline over Verdigris Wash holding the time range in 11.5px at 600. The Any time cell or the Inbox tray under a drag takes Verdigris Wash and a 1.5px Verdigris inner edge. Clicking or drawing over empty time opens capture on that slot, the field already holding the day, time and length.
- **Motion:** a block eases its colour and opacity in 120ms and the ghost its place in 90ms on the house curve, only under `prefers-reduced-motion: no-preference`. Blocks themselves do not glide.
- **First day:** an account that has never stored an item (deleted ones count as stored) sees one example block for each of its first three areas on today's column: a 1.5px dashed outline in the area's colour mixed toward Hairline, no fill and no state mark, its words in 12.5px Ink Quiet. Examples are `aria-hidden` and take no pointer and no focus. An area named Work gets "Write the plan" at 10:00, Home "Groceries" at 18:00, Health "Walk" at 12:30; other areas take what is left in position order. One Ink Quiet line under the grid says they are examples. Above the capture field a 15px Ink Secondary lead says what to type, and the placeholder turns through three real capture lines every 3.5s (static on the first under reduced motion). The first capture's status line says what was understood in a sentence and links to the day it landed on, or to the Inbox.

### The detail panel
One column on Sheet, no card: hairline-parted groups (`border-rule-soft`), every line on an 8px rhythm with a 16px icon in a fixed first column so all values start at one left edge. At 317px, 380px, 480px and as the phone sheet it reflows by wrapping, never by cutting a label.
- **Head:** the open-in-a-new-window and Close icon buttons (named, with tooltips), then the done tick and the title, which reads as text until hovered or focused. Under it, two quiet chips that open a picker (below): Type (Task, Event, Checklist, each with its small glyph; a plain word for a note or subtask) and Area (its colour dot and name; None is a dashed ring). After the areas, below a hairline, the Area menu offers New area… (a name and the palette in the same layer, the next free colour already chosen; Enter adds it and files the item in it), Change colour (the palette for the item's area, saving as it is picked, then Done) and Manage areas (Settings).
- **Picker** (`Picker`, `src/components/picker.tsx`, drawn by `Floating`): every choice in the panel (Type, Area, Estimate and the repeat editor's How often, unit, On and Ends) is a chip or a small field that opens the app's own menu, never the platform's. The WAI-ARIA menu pattern: the trigger is named "<what>: <current choice>" with `aria-haspopup="menu"`; choices are `menuitemradio`, actions `menuitem`. Rows are 36px (44px under a coarse pointer), 14px Ink on the frosted Sheet, a 16px check column marks the current choice in Ink, then the mark (dot or glyph) and the words. Hover and the focused row take the neutral Hover wash; only the focus ring is Verdigris. Down, Up, Enter or Space opens it on the current choice; arrows wrap, Home and End go to the ends, typed letters jump by the entries' words (and are not page shortcuts while it is open); Enter picks; Escape or Tab closes it and focus goes back to the chip.
- **When group:** the date line ("Wed 7 Oct", the year only when it is not this year) opens the same popover as the Inbox's Plan for (Today, Tomorrow, No day, Another day), so there is no separate Move to. The time line is one inline range, two small fields, with an Any time switch on the same line; with no time the fields stay folded away until the switch is turned off. Repeat reads the rule in words ("Does not repeat", "Every 3 weeks on Mon, Wed") and opens the editor under it. Due shows as an "Add due date" line until set. A series, or an occurrence for All of them, shows First day in place of the date, so a day is never shown twice.
- **Tags and Notes:** chips and an inline "Add a tag" field after them; Notes is one small heading with a plus and a link icon button, each linked note a one-line row. Subtasks, only on items that hold them, keep the same small heading.
- **Foot:** Delete as a quiet text-and-icon button, with the same inline confirmation as before. An occurrence shows Skip this one or Restore this one, and Stop repeating from here.
- **Labels:** one style, 13px Ink 2, only where a field needs a name (Every, On, Ends, Due by, First day); everything else is an icon and a value, with the full name on the control for a screen reader and the visible words always inside it (Label in Name).

### Orientation (where you are, what is next)
Added after the owner said a busy day felt lost and overwhelming (`docs/ux-clarity.md`).
- **At a glance:** under every day's, week's and month's title, one `page-summary` line, built by `src/features/day/glance.ts`: where it sits from today, then how it stands, joined by middle dots ("Today · 3 of 10 done · now: Focus block · next: Design sync at 16:00 · 1 due"; "This week · 3 days left · 15 open · 2 due · 4 in the Inbox"; "Nothing left today"). It doubles as the page's place in time, so no eyebrow sits over the title. A day with items adds a 160px ruled progress line under it (`ProgressLine`, `src/components/progress-line.tsx`): dashed for what is still to do, solid Ink Secondary for what is done, as on Lists. Never a ring or a donut.
- **Next up:** at the top of Today, under the tool row, a small label (13px Hanken 600, Ink Secondary, like Due soon and Left over) over compact rows, one line each and 44px tall: the done tick (the glyph as a checkbox), the title (700 while happening, cut short with an ellipsis), then at the row's end in 12px Ink Quiet the due mark, the area and when: "Now, until 15:00" in Verdigris 600 for what is happening, "16:00 to 17:00" for an event, "18:00" for a task, "Any time". In a row under 26rem the area is its dot alone, its name kept for screen readers. Held to 720px. On a phone it folds behind one 44px line ("Now: Focus block") that opens it.
- **Focus:** an outlined toggle after Grid/List, Ink-filled while on (the segment rule). On, the grid dims every block that is not happening now to 38% (the grid's `dim`), Next up shows everything happening, the next three by time and everything due, and the plan nudge, what is left over and the week's pulse step aside until it is off. Kept per device in the `focus` cookie, read on the server, so the first paint is right.
- **Done folds:** done chips in Any time and the Inbox tray, and done List rows, fold into one quiet "Done (n)" disclosure (13px Ink Quiet 500, a 10px chevron that turns, no turn under reduced motion). A chip just ticked stays where it was for four seconds, or while it is open in the panel, then folds.
- **Left over** sits below the day, not above it: today's plan first.
- **Past days** on the Week set their weekday and number in Ink Quiet; today's number sits on an Ink disc, as on the Month.
- **Tour:** a new account's Today opens with four steps in a ruled section (Hairline above and below, no fill) under the tool row: a 17px Bricolage Grotesque title, one or two sentences in Ink Secondary held to 62ch, then Back (outline), Next or Done (Ink), "Tour, 2 of 4" in 12px Ink Quiet, and Skip the tour at the row's end. Never a modal or a pointer bubble over the page. Finishing or skipping writes `tour=done`; the Guide's "Take the tour again" writes `tour=replay` and goes to Today.

### The due mark
`DueMark` (`src/features/today/due-mark.tsx`): a 9 by 11px flag drawn in line (a pole and a pennant) and words from `dueWords`: "Past due", "Due today", "Due tomorrow", "Due Tue" within the week, "Due 3 Nov" after. Once the date has come the pennant is filled and the words go to 600 in Ink Secondary; before it, outlined and in the row's metadata ink. Shown on Score beams and chips, List rows, Week rows and Next up. Never red, never a count of days late; it is the same sign everywhere, so it is learned once.

### Buttons
- **Shape:** gently rounded (6px); outlined variants 6px to 8px.
- **Public primary:** Verdigris fill, On Verdigris text, body size (`--fs-body`, 15 to 17px) at 600, a full pill, 48px tall growing to 54px. It carries a 26px beam after its words, dashed at rest and, under the pointer or focus, solid and a step on (3px), as a planned item turns live (`ActionBeam`, `src/components/public/site-chrome.tsx`). Hover mixes 14% ink into the verdigris over 150ms; a press sinks it 1px and to 97% with an inset shade in 90ms, and letting go springs it back (420ms, `cubic-bezier(0.34, 1.56, 0.64, 1)`). No glow, no magnetic pull. Used only for Start with today, the landing's way in (in the hero and again at the close). The header's Sign in is a plain text link for returning users.
- **Public quiet:** hairline border, ink text, same size and press; hover strengthens the border to Field Stroke. See it work carries a down arrow that steps 2px down under the pointer or focus. Text links on the public pages (Sign in, the footer's, the privacy page link) draw their underline in from the left over 320ms (`drawnLink`).
- **Ink:** Engraving Ink fill, Paper text, 500. The in-app primary action (New note, Search, Delete account once confirmed). Hover drops opacity to 0.9.
- **Outline:** hairline border, 6px by 12px, hover Hover Tint, pressed Press Tint. Secondary in-app actions.
- **Pill** (`pill` utility): the one small action beside a line of text (Plan for today, a day choice, Unpin, Remove, Restore). A full radius, Hover Tint ground and Ink Secondary 13px at 500; hover and press take Press Tint and Ink; pressed (`aria-pressed`) inverts to Ink with Paper text; disabled dims to 60%; 44px tall under a coarse pointer. Callers set only size and spacing (32px tall in the rows of Countdowns and Goals).
- **Text and icon:** borderless, Ink Secondary, 32px square for icons; hover takes Hover Tint and Ink, pressed Press Tint.
- **Segments:** the chosen part of a segmented choice is a raised sheet on a Press Tint track. The Day's view switch (Grid, List) is `Segmented` (`src/components/segmented.tsx`): segments on a recessed Rail Paper track with a Hairline Soft inner edge, 10px corners and 2px of room, the chosen one a raised sheet (8px corners, a soft shadow) under Ink words at 600 that slides to a new choice over 220ms on the house curve (FLIP from where it was; none under reduced motion). It is the one control for the form a day takes: the List is the day as a plain agenda, with inline rename, swipes and the Done fold, and reads better than a grid on a day of mostly any-time tasks. There is no Day, Week, Month segment any more: the side panel is the only switch between them (ADR-0004). Settings' Theme, Density and Changes apply to one or all keep their Ink fill without a slide.
- **Easing between states:** links, buttons and fields ease colour, background, border and opacity over 140ms on the house curve (a base rule in `globals.css`). Movement keeps its own timing.
- **Touch:** under a coarse pointer every control is at least 44px tall: nav links, the day and week steps and date field, every text field (a base rule), chips, Plan for, the leftover and Settings buttons. A text button inside a row (an item title) keeps its size and gains a 44px hit area through the `tap-y` utility.
- **Focus:** a global 2px verdigris outline with 3px offset on every `:focus-visible`.

### Chips
- **Style:** Sheet fill, hairline border, 8px radius, 8px by 12px, 500 weight, glyph at 28px wide, then title, repeat mark, subtask count and up to two tags.
- **State:** hover strengthens the border to Field Stroke; selected turns the border verdigris and doubles it with an inset ring; done drops to Ink Quiet at 400; lifted fades to 35%.

### Inputs / Fields
- **Style:** Sheet fill, Field Stroke border, 8px radius, 10px by 14px. The capture card (`composer`, `capture-field.tsx`) is the field at 17px with no box of its own on a Sheet card, 22px corners and the Float shadow, 560px wide and 72px down on a wide screen; a round Ink send button at its end; under it one line for the hint, the preview, "Saving" or an error.
- **Focus:** the global verdigris ring; the caret is verdigris.

### Navigation
- **Places:** every page a person goes to is one row of the `PLACES` table in `src/components/shell/places.ts`: its label, route, a hint of a few plain words ("Captured, with no day yet"; Inbox, Due and Lists also put theirs under their title), its panel group, whether it is a phone tab, its G-then-letter key and the palette's extra words. The side panel, the phone bar, the More sheet, the palette and the G keys all read it, so they never disagree. The groups (ADR-0004): **Calendar** (Day, Week, Month, Year), **Tasks** (Inbox, Due, Done), **Library** (Lists, Goals, Notes, Tags, Timetable). Countdowns, Weekly review, Search and Settings belong to no group: they are reached from the palette, their G keys and the links that lead to them (Countdowns from Today's side column and the Year's foot). The Today place is named Day in the panel and the phone bar, where it is a span rather than a date: from a calendar view the three calendar places open the day, week or month that holds the day on screen, and D, W and M do the same. Search and Settings belong to no group; the search field and the account menu reach them.
- **Side panel, top to bottom:** Rail Paper. The wordmark with the crossing-axes mark. **Create** (a 40px Ink button with a plus, the word and its key; it brings in the capture card) with search beside it, a 40px square button that opens the palette. **The calendar switch:** Day, Week, Month and Year side by side on one track, the current one a raised sheet; still a list of links under the hidden heading Calendar. The small month (left out on the Month and the Year). Then **Tasks** and **Library**, rows of 32px whose current one has a Press Tint fill and heavier Ink words, and last **Areas**, the ticks. At 900px tall it all shows without scrolling. The Account row stays at the foot. Folded to icons, the switch stacks like the rest.
- **Account menu:** the Account row (settings glyph, the word, a small up chevron) opens a native `popover` just above it, 184px wide on Sheet with a Hairline border, 8px radius and the Float shadow: Settings, Theme, Sign out (a real POST form), then Privacy and Terms in 12px Ink Quiet under a Hairline Soft rule. It lifts 4px and fades in over 160ms (none under reduced motion). Opening it moves focus to Settings; Tab walks its items in order; Escape or a click outside closes it and focus returns to the row, which carries `aria-expanded`. On a Settings page the Account row takes the raised tab and tick, as More does on a phone. Every row is 44px under a coarse pointer.
- **Page header and the calendar bar:** every signed-in page has one header (`src/components/shell/page-header.tsx`): the title row, with the page's own controls at its trailing end and the Guide always last; then the summary line and the filter; then capture on a row of its own, 440px at most. On Day, Week and Month the title row is the calendar bar (`calendar-bar.tsx`, one component for all three): **Today** (a 36px Sheet button, Ink Secondary while the page already shows today), the two steps as a joined pair of 40px chevron buttons, then the range as the page's `h1` in the Headline step. The title is a button with a small down chevron: it opens a native popover holding the small month and, under a Hairline Soft rule, a Go to date field for a typed date. `[`, `]` and T step; D, W and M switch span. Under 56rem of page column the title drops to its own line under Today, the steps and the controls.
- **Phone calendar pages (below 760px):** the header is 44px and holds the Day, Week, Month and Year switch, its thumb sliding as a span is tapped. Under it a sticky glass bar (`phone-bar`) holds the date at 20px, Today when away from it, and the steps; the Day has its week there instead (`week-strip`: letters over 34px numbers, the day on screen on an Ink disc, today in the accent). The two read as one bar, with one hairline at its foot. Create opens the capture card (`composer`): 22px corners, at the top of the screen so the keyboard never covers it.
- **Phone (below 760px):** four pieces instead of the side panel. (On a calendar page the header is the one above.) A 48px header line that the page's own title starts in (28px, no wordmark), clear at rest and glass with a Hairline Soft rule once the page scrolls, when it holds the title at 17px. At its end, the palette as a 44px search-glyph button ("Search or go to"). **The dock** (`glass-dock`): a 60px capsule of frosted Sheet floating 12px off the screen's edges (level with the home indicator where there is one, `--dock-b`), holding Calendar, Inbox, Due and Notes (Calendar opens the span last used), each a 24px icon over an 11px label in Ink Secondary, then More. The current tab is Ink at 600 with its icon filled at 20%, on a Press Tint thumb that slides to a tab as it is tapped (`--dur-sheet`, none under reduced motion); More takes that look when the page is one of its own. Counts are small Ink badges on the icon's shoulder. The four tabs are fetched whole while the dock is on screen and again after any change, so a tap never shows a skeleton; coming back to the app after a minute reads them again. **Create**, a 60px Ink circle with a plus, stands at the dock's end, so it never lies on the page's words; it does what the side panel's Create does, and is left out on a note, Settings and the Timetable, where the dock takes the whole width. Tapping the current tab scrolls to the top. Pages change at once, with a 120ms fade. More opens a native `<dialog>` sheet that rises from the bottom (420ms on `--ease-sheet`, none under reduced motion) on Sheet with 22px top corners, a grabber (a pull down closes it, as it does an item's details and a block's peek: `use-sheet-drag.ts`), the Float shadow and the palette's backdrop. It opens on the pages: three columns of 60px tiles, a 20px icon over a 13px name, for every place off the bar (`SHEET_PLACES`), the current one on Press Tint. Then Areas (48px rows with the same ticks) and Account (Guide, Theme, Sign out), each under a Hairline Soft rule, and Privacy and Terms last. Escape, a tap on the backdrop or a link closes it, and focus returns to More. The page ends above the bar.
- **Palette:** its Go to entries are the same places plus the Guide, each with its hint in 13px Ink Quiet at the right and, from 760px, its G key as two `kbd` caps ("G I"). With nothing typed it lists, first, the item the screen has selected, then **Recent**: the last four days, weeks, months, notes or tags this browser opened that are not places, by their page title (kept in `localStorage` as `axiis-recent`, read only once the dialog is open, so nothing server-drawn depends on it). Its status line then suggests what to type ("Try “next friday”, “nov 3”, a #tag, or a line to capture.").
- **Capture from anywhere:** `C` and Create bring in the capture card on every page. Today, any day, Week, Month, Inbox and Lists file what is typed their own way; elsewhere it is the app's own capture. A press beside it, Tab out of it or Escape puts it away and keeps the words.
- **Day, week and month steps:** the calendar bar (see Page header and the calendar bar, above). The Day, Week, Month segmented switch that once led this row is gone; the side panel is the only switch (ADR-0004).
- **The Week on a phone** opens at its first day, so the at-a-glance line stays in view, and when today is a later day of it a quiet "Jump to today, Friday" link (a down arrow, 44px) sits above the days and scrolls to today's heading. From 50rem, where the seven days stand side by side, the link is gone.
- **The detail panel and history:** opening an item adds a history entry and picking another item replaces it, so the browser's Back closes the panel and Forward opens it again; closing (Escape, the close button, deleting) steps back over the entry it added, or replaces the address when the panel came from a link. Escape closes it from anywhere on the page unless something closer used the key (a text field, a dialog or popover, a drag, a row that closes it itself), and focus goes back to what opened it. One `useItemSelection` hook (`src/features/detail/use-item-selection.ts`) does this for every screen.

### The undo note
`UndoToast` (`src/components/undo-toast.tsx`, one for the whole app, held by `QuickActionsProvider`): after a change that moves something out of sight (an Inbox item planned or ticked done, a row deleted, skipped, planned or moved to the Inbox from its actions), one note floats centred over the page's foot, 24px up beside the rail, 12px above the bar on a phone: Sheet, a Hairline edge, 8px radius, the Float shadow (it floats), 14px Ink text such as "Read the lease is planned for tomorrow.", and an underlined Undo text button, 36px tall, 44px under a coarse pointer. It rises 8px as it arrives (none under reduced motion), stays six seconds, waits while a pointer rests on it or focus is inside it, and Ctrl Z or ⌘Z does what Undo does while focus is not in a text field. Undo says what it did in the same place ("Read the lease is back in the Inbox.") and puts focus back on the item. Only the words are the `role="status"`, so a screen reader hears the news, not the button. No verdigris, no icon, never red. A failed save still says so in the page's own status line under the capture field.

### Clearing the Inbox
Each row's Plan for opens Today, Tomorrow and Next week (the first day of next week) as outlined buttons, then Another day with its date field. From the keyboard, J and K or the arrows move between titles, and on a row in focus 1, 2 and 3 plan it, 4 opens its date field. Each choice shows its digit as a 12px Ink Quiet figure after its word on a fine pointer only, and one Ink Quiet line under the list says the keys (on a fine pointer only). Planning moves focus to the next title, so the keys can clear the list without the mouse. An Inbox emptied on this visit says "All planned." before its usual empty line.

### Loading
A loading page is drawn in the shape of the page it becomes, in Press Tint strokes and real hairlines, breathing slowly (`animate-breathe`, 2.4s, opacity to 45%; still under reduced motion). A day draws its title, the hour axis at 76px and three 85px staves with a 104px label column; a week draws seven ruled day columns; a month draws its weekday heads and five ruled weeks of day cells, 8rem tall when wide and 56px when compact; Inbox and Lists draw the capture outline above their ruled rows; the other list pages draw ruled rows only. Each is one `role="status"` that says Loading.

### The Month
A calendar of one month, `/month` for this one and `/month/<YYYY-MM>` for any other, drawn in `src/features/month/`. The server works out every day; the page only draws.
- **Grid:** whole weeks from the week's first day (Monday, `WEEK_STARTS_ON`) on or before the 1st, five of them, six when the month needs a sixth. Square ruled cells (Hairline) under a row of weekday heads in 12px Ink Secondary (`Mon`, or `Mo` when compact). Days of the months either side keep their marks and set their number in Ink Quiet. The 1st names its month beside its number ("1 Oct"), so a row that crosses months reads at a glance.
- **Today:** its number on an Ink disc with Paper text, the place-in-time version of the Ink-for-Selection Rule. Verdigris stays for a live item's glyph, the drop target under a drag (Verdigris Wash), a selected item (wash and ring) and focus.
- **Marks:** at most three a day, sent from the server with a count of the rest. Day-only items first in area order, then timed ones by start, then due dates. Each is one 22px line: the glyph at 72% (its head and line form carry type and state), the start time in Ink Quiet, then the title, truncated by CSS. A later day of an item that runs past midnight says "to 01:00" and is not draggable. A due date reads "Due", or "· due" after a planned time on the same day. The area is in the mark's name and tooltip, and on the phone's day list. The mark's name starts with its time and due word, as drawn. "+2 more" links to the day.
- **Compact (the month column under 36rem: phones, and a tablet beside the rail):** cells are 56px tall and show the number over up to three 6px dots (Ink filled while planned, a hollow ring once done, Verdigris while live) and "+N". The chosen day is tinted with Hover Tint and listed under the grid in 44px rows (glyph, time, title, area), with a link to open it. A first tap chooses a day, a second opens it.
- **Keys and pointer:** the grid is an ARIA grid with one focusable day (roving tabindex), named by its content: an `sr-only` "Wednesday 14 October, 3 items", then its marks. Arrows move a day or a week, Home and End go to the week's ends, Page Up and Page Down keep the day of the month in the next or last month, Enter or a click opens the day (Today when it is today). Tab reaches the focused day's items. Marks drag to another day with the Week's gesture and its move action; a click or Enter on one opens the detail panel through `?item=`.
- **Capture:** the tool row's field is labelled with the day in focus, and a line that names no day lands on it.
- **Jump to month:** gone as a control of its own. The Month's title opens the same date jump as the Day and the Week: the small month, and a Go to date field under it.

### The Year
Twelve small months, `/year` for this one and `/year?y=2027` for another, drawn in `src/features/year/` (a fourth calendar span, ADR-0004 amendment of 2026-12-08). The server counts every day in one bounded read; the page only draws.
- **Layout:** one column under a 26rem year column (phones), two to 46rem, three to 64rem, then four. Each month is its name (display face, 15px, a link to that Month), two-letter weekday heads in 11px Ink Quiet, and always six weeks of 36px rows (44px under a coarse pointer), so months line up; days of the months either side are blank, so each day is drawn once.
- **Density:** a day's fill says how much is planned or timed on it (open and done; notes and dropped items do not count; a timed item counts on each day it covers): none, one, two or three, four or five, six or more, as `--density-1` to `--density-4`, plain Ink at 7, 14, 24 and 36% by day (9, 16, 25, 34% at night). Never an area's colour, never a warning hue. Ink text keeps 5.6:1 or more on every step. Fixed steps, not shares of the busiest day, so a day reads the same in any year.
- **Done:** a day whose items are all done is drawn hollow (a 1.5px Ink Quiet outline, no fill), the line form for done.
- **Term:** a 2px Hairline line runs under the timetable's term days, unbroken along a week; a break is a gap in it.
- **Marks:** a countdown day has a 5px Ink dot at its top right; a goal's target day a 5px Ink diamond, beside the dot when both fall on it.
- **Today:** its number, semibold, on a 22px Verdigris disc (26px under a coarse pointer) with On Verdigris text: the colour of now (the Month marks today with an Ink disc; the Year's fills are Ink, so an Ink disc would sink into a full day). A disc, not a ring, so the focus outline outside the day reads apart from it, and both read when today has focus.
- **Key:** under the months, a Hairline Soft rule and the marks it uses, each beside a drawn sample: the four steps, All done, Term (breaks are gaps), Countdown, Goal target.
- **Keys and pointer:** each day is a link to that Day named in full ("Tuesday 10 March, 3 items, 1 done, in term, countdown: Chemistry exam"); one day takes Tab, and only that day's month name before it (the other names leave Tab, as the Month's cell links do, and take it once a day in their month has focus), so the grid is two stops from the header; arrows, Home, End, Page Up and Page Down move as on the Month, held inside the year. `[` and `]` step the year.
- **Empty and full:** a year with nothing in it says "Nothing planned in 2027 yet." with what will show; a year whose read hit the cap says some days may look quieter than they are.

### Goals, Countdowns, the Timetable and class pages
Four Library-shaped pages that share one frame: a centred column up to 880px (`px-4`, `rail:px-9`), the page header with its Headline and summary line, a status line for saves and Undo, and their lists as raised cards (`surface`) of ruled rows on `--row-y`. Each opens the detail panel beside it (a 328px column from 1180px) through `?item=`.
- **Goal mark** (`GoalMark`, `src/features/goals/goal-mark.tsx`): a goal's progress in line form. A 1.5px ring, 20px (24px on the goal's page), with a disc that grows from the centre as linked items are done, its area the share done; solid once all are, and a dashed hollow ring while nothing is linked, like anything planned. `aria-hidden`; the words beside it ("3 of 5 done") say the same. The goal's page adds a `ProgressLine` (a dashed Ink line filled solid to the share, 160px).
- **Goals** (`/goals`): one row per goal, open first: the mark in a 28px column, the title (500 Ink, a link to the goal; 400 Ink Quiet once completed), then a 12px Ink Quiet line with the progress words, the target date and the area's dot. An add form sits under the list. Archived goals fold shut under an "Archived N" disclosure at the foot ("Put away, not deleted"), each with a Restore pill.
- **A goal** (`/goals/<id>`): a back link to Goals, the mark and the title edited in place in the Headline step, the progress line, then the Aiming for date, the Area picker and text buttons for Mark completed and Archive. Add a step, then the linked items Open and Done as card groups under 18px display-face heads. In the detail panel every task, checklist and note has a Goal picker ("No goal" first).
- **Countdowns** (`/countdowns`, no panel group): every pinned item, soonest first, each row its title (500 Ink), "12 days left, 20 December" ("Today" and "Tomorrow" when that near) in 12px tabular Ink Quiet with the area's dot, and an Unpin pill. A day that has gone moves under a quiet "Past" head, its title at 400 Ink Quiet, with Remove; nothing there speaks of lateness. The detail panel's countdown row (a stopwatch icon) reads "Pin as a countdown" or "Counting down. Unpin". On a wide Day the nearest few sit in the side column (`CountdownsStrip`, a `side-part` card headed in 13px Ink Secondary at 600), each the area dot, the title and how long is left, closed by an "All countdowns" link. The Year marks a countdown day with its dot.
- **Timetable** (`/timetable`): three sections under 20px display-face heads: the term (start and end dates), the classes (a card of rows, each the class name, its weekly times as "Mon, Wed, 09:00 to 10:00" on the reader's clock, and edit and remove; the class form is a `surface` card with name, room, weekdays, times and area) and the breaks (a card of date ranges; with none, a ruled line, Hairline above and below, says "No breaks yet"). A class is a repeating event, so everything here draws on the Day, Week and Month like any other event, and the Year runs its term line under term days.
- **A class** (`/timetable/<class>`): a back link to Timetable, the class name as Headline, its times, room and area in 13px Ink Secondary, then "Next: Tuesday 10 March, 09:00" in Ink (or "No more sessions this term." in Ink Secondary) and a count of its coursework. Add coursework, then Open, Done and Notes as card groups, and a closing link to change the class on the Timetable. In the detail panel a task, checklist or note has a Class picker ("No class" first) and, for one-off work, an Exam pill that pins it as a countdown.
- **Empty:** each says what will show and how to get it there in Ink Secondary, held to about 52ch to 60ch ("Pin an exam, a deadline or a trip from its details, or from its More menu, and it shows up here and on Today."). On a database without its migration, Countdowns says "Not available yet." and the rest of the app works as before.

### Note Toolbar
A sticky bar over the note body, held to the body's 68ch measure, with a Hairline Soft rule beneath. Its 32px icon tools (44px on touch) sit in three named groups: Type (Heading, Subheading, Quote, Code), Style (Bold, Italic, Link) and Lists (Bulleted, Numbered), each name in 12px Ink Quiet from 640px and spoken only below. It stays on screen while the note is open, so the tools are found without focusing the body first. A pressed tool is filled with Ink.

### Motion
Movement is spent on three moments, each on the house curve and each dropped under `prefers-reduced-motion`:
- **A change of page** (a new path, not a new query): React's `<ViewTransition>` in `src/components/shell/page-transition.tsx`. The old page fades in 120ms; the new one waits 80ms, then fades in over 220ms while rising 6px over 360ms. The rail does not move. A change of query (the selected item, Score or List) is the same page and keeps the Score and List morph.
- **The detail panel arriving:** 16px in from the right beside the page, 8px up when it stacks under it, 320ms. Movement only, no fade, so its text is never measured half-transparent.
- **A sheet rising:** a phone's sheets, 420ms from below on iOS's curve, and back down under a finger; the palette and Guide keep their 200ms rise.
The done sweep on a glyph and the beam glide stay as they were. Hover and press only ease colour (140ms).

**One motion system for the signed-in app.** Motion explains a state change and is never decoration. Tokens live in `@theme` in `globals.css`, the one place to tune: durations `--dur-quick` 120ms (leaving, feedback), `--dur-settle` 200ms (a popover, a state change), `--dur-travel` 320ms (a sheet, a panel, an item crossing the page); easings `--ease-axiis` for arriving, `--ease-exit` for leaving (faster), `--ease-drop` (one overshoot of about 3%, for a thing set down by a hand; never on a time reading, a page or text) and `--ease-spring` as before. Only transform and opacity move, input is never held back (the animation is cosmetic, interruptible, and the state is already final), and under `prefers-reduced-motion` nothing travels: arrivals fade in 100ms and leavings are instant.
- **Items on the grid** (`useItemMotion`, `src/features/calendar/item-motion.ts`): positions are read once per render and only items that changed are animated (none at all above 24 changes at once, which is a filter or a new view, not an action). A block or chip that moves glides to its new place (240ms); one planned from the Inbox tray, or sent back to it, travels as a look-alike over the page and the real one takes over as it lands (320ms), so Inbox to grid and back reads as one object; a new block grows in at its slot (200ms, from 96%); a deleted or cleared one fades where it stood (140ms) while the Undo toast rises. A pointer drag shows the ghost as before and lands the block with the same glide. The now line is placed by `translate` and glides to each new minute (800ms). Stepping to another day or week slides the columns 28px the way you went (280ms) while the sticky headers stay put; the page does not turn between days of one view (`placeOf`).
- **Leaving**: the detail panel, the Left over and Plan your day cards clear with a View Transition exit (`aside-out`, `card-out`, 120ms); the More sheet, its scrim, the palette and the account menu use `@starting-style` and `allow-discrete` transitions, so they leave as they came, faster. The Undo toast fades out 120ms (and is `inert` while it does). Popovers arrive with a 4px rise, 97% scale and a fade (200ms). The done mark turns from dashed to hollow over 200ms.
- **For tests**: motion is on in e2e, so anything a test must click holds still or settles in 320ms, and Playwright's actionability waits for it.

### Interaction tokens
Set for acting on an item where it is drawn (`docs/ux-roadmap.md`). The tokens live in `@theme` in `globals.css`; every movement is dropped under reduced motion, and colour keeps its 140ms ease.
- **Easing set.** `--ease-axiis` (`cubic-bezier(0.16, 1, 0.3, 1)`, the house curve) for anything that arrives or settles. `--ease-exit` (`cubic-bezier(0.4, 0, 1, 1)`) for anything leaving, which should go faster than it came. `--ease-spring` (`cubic-bezier(0.34, 1.56, 0.64, 1)`, one small overshoot) only for a thing let go under a hand: a swiped row snapping back, a pressed control released. Never on a page, a dialog or text.
- **Durations.** `--dur-quick` 120ms (a menu or a cluster appearing, an exit), `--dur-settle` 200ms (a popover arriving, a row's actions sliding out), `--dur-spring` 360ms (a spring back).
- **Pressed and hover.** Unchanged: Hover Tint under a resting pointer, Press Tint while held. An icon button in a cluster or menu also moves its glyph 0.5px down while pressed (no scale), so a press answers before the save does.
- **Popover.** A native `popover` (light dismiss: Escape and a click outside close it, and focus returns to what opened it). Sheet frosted over the page (`glass-float`: 86% Sheet with a 24px blur, solid Sheet where the browser cannot blur or the reader asks for less transparency), a Hairline edge, 8px radius, the Float shadow, 12px padding, at least 224px and at most the window less 32px, placed under its trigger and held 16px inside the window, flipped above when there is no room below. It rises 4px and fades in over `--dur-settle` on the house curve, and leaves over `--dur-quick`. The first control takes focus as it opens. One component draws every such layer (`Floating`, `src/components/floating.tsx`, placed by `placeNear` in `src/lib/placement.ts`, which the Month's Jump to month uses too): Tab past its last control, or Shift Tab before its first, closes it and goes back to what opened it; a click outside closes it and leaves focus where the click put it; arrow keys, Home and End move between the buttons of a row of choices; the page scrolling or resizing under it closes it. A trigger carries `aria-haspopup` and says `aria-expanded` while its layer is open. Inside, a section head is 12px Ink Quiet 500 (never the Overline, which is the rail's), choices are the outline buttons of the Inbox's Plan for, and a row of swatches is the colour picker's.
- **Menu.** A native `popover` holding a `role="menu"`: the same Sheet, edge, radius and shadow as a popover, 4px padding, 200px to 280px wide. Each item is 32px (44px under a coarse pointer), 13px Ink 500, a 16px icon in Ink Secondary on the left and its key in 12px Ink Quiet on the right (fine pointer only). The active item takes Hover Tint, never Verdigris Wash, since a menu item is a control, not a selection. Separators are Hairline Soft rules with 4px above and below. A destructive item (Delete) is Ink like the rest, with its icon; never red. Arrow keys move, Home and End go to the ends, a letter jumps to the next item starting with it, Enter or Space runs it, Escape or Tab closes it and focus returns. A context menu is the same menu opened at the pointer, held inside the window.
- **Row actions cluster.** The quick actions at the end of a row, beam, chip or mark (`RowActions`, `src/features/actions/`). Icon buttons 28px square (44px under a coarse pointer), 16px glyphs in Ink Secondary on 1.5px strokes, 2px apart, on the row's own ground, with a Sheet backing and Hairline Soft edge only where the cluster sits over drawn content (a beam's label, a chip). Order: Done (where the row has no done box of its own), Rename, Plan, Area and tags, Delete, More. Hidden at rest, it appears on hover of the row or focus inside it (`opacity` over `--dur-quick`), in room the row already reserves, so nothing moves. Under a coarse pointer the hover cluster is not drawn; each row keeps one 44px More button, so every action has a way in without a gesture. Each button is named with the row's visible title ("Rename Read the lease"), so the name holds what is on screen. On a beam the cluster sits above the label's right end and never over the resize grip; it takes pointer events only on its own buttons, so a drag from the beam is a drag.
- **Inline rename.** The title is swapped for a field of the same size and weight in place (Sheet, Field Stroke, 6px radius, no change of row height). Enter saves, Escape cancels, an empty title keeps the old one, and focus returns to the title.

### Row actions, as shipped
`src/features/actions/`: `QuickActionsProvider` (in the app layout: the one undo note, the change drawn before a save answers, which title is a field, one lazily loaded layer for menus and popovers), `context.ts` (what a view reads), `row-actions.tsx` (`rowProps`, and `RowActions` and `RenameField`, whose code, `cluster.tsx`, loads beside the page), `layer.tsx` (the menu and the Plan, Area and tags, Delete and Rename popovers), `model.ts` and `quick-item.ts` (pure, tested).
- **Where.** Today's List, Next up, the Inbox, Due, Lists, a tag's page: the cluster lies over the row's trailing end on its own ground (Paper, or the selected row's wash mixed over Paper), faded in from the left; on the Inbox it sits left of Plan for, so Plan for stays where the hand expects it. The Notes list and Search: at the row's top right. The Score: beside a beam's end, past its resize grip, on Sheet with a Hairline Soft edge, while the beam is hovered or focused, and not drawn during a drag; beside a chip in Any time and the Inbox tray the same way. The Week: Done and More in a row's top right corner (a day column is too narrow for six), the full cluster beside a tray chip. The Month: Done and More beside a mark.
- **What each does.** Done ticks it (left out where the row has its own done box). Rename turns the title into a field in place, or opens a title field over a beam, chip, mark, note or search hit. Plan opens Today, Tomorrow and Next week as outlined buttons, Another day with a date field, and, once it has a day, At with a time field on the reader's clock and Any time. Area and tags opens the areas as pills (None first, the chosen one ringed in Ink, arrows move and choose) over the detail panel's tag field. Delete takes a one-off away at once with Undo; one time a series happens asks Skip this day or Delete every time (which asks again, with focus on Keep it); a series' own row asks before deleting every time. More holds Duplicate, Make it an event or Make it a task, Move to the Inbox (a one-off with a day), Delete every time (an occurrence) and Open details.
- **Ways in.** A fine pointer resting on the row, focus inside it, a right-click (every action, then More's, as one menu at the pointer), and the keys on a row in focus: E, P, D, Delete or Backspace (on the Score and the Week those keep sending an item to the Inbox), `.`, the menu key or Shift F10. Under a coarse pointer the hover cluster is not drawn; list rows keep one 44px More button, and the Score, Week and Month keep a tap that opens the item.
- **Saying so.** Each change is drawn at once and dropped if the save fails; the undo note says what happened or why it failed. A delete, a skip, a plan and Move to the Inbox offer Undo, which puts focus back on the row.
- **Swiping between days** (phones, the Day and the Week, `use-swipe-days.ts`): the sheet follows the finger; let go past 30% of the width, or flicked, it leaves that way in 200ms and the next days come in from the other side in 300ms, both on `--ease-sheet`'s curve. Let go sooner it settles back. Nothing travels on its own under reduced motion. A List's rows keep their own swipes, 24px at each edge is the system's, and the arrows always do the same.
- **On a touch screen** (`gestures.ts`, loaded only under a coarse pointer, and only on rows of Today's List, the Inbox, Due and Lists; never the Score, whose axis scrolls sideways): a swipe right past 72px ticks a row, a strip of Ink with Paper "Done" (or "Open again") growing from the left edge under the finger; a swipe left past 56px leaves Plan (Press Tint) and Delete (Ink, Paper text) standing 152px wide at the row's end, the first one focused, until a choice or a tap elsewhere; a still press of 500ms opens the row's menu where it pressed (Android's own long press does the same through `contextmenu`). The row itself never moves, so nothing under the finger jumps. A move more down than across is a scroll (rows take `touch-action: pan-y`). The strip settles back on the spring (`--ease-spring`, `--dur-spring`), or at once under reduced motion. The 44px More button is always there as the way in without a gesture.
- **A change to many.** Shift, Ctrl or ⌘ with a click on a row chooses it (Shift takes the rows between too), X chooses the row in focus, and Choose in a row's menu starts Select mode on a touch screen, where taps choose. A chosen row takes Verdigris Wash with a 3px Verdigris edge on its leading side (the selected thing), and its Ink Quiet text steps up to Ink Secondary, as on a selected row. One bar floats over the page's foot, above the undo note (Sheet, Hairline edge, 8px radius, the Float shadow, `bulk.tsx`): "3 chosen" in a `role="status"`, then Done (or Open again), Plan, Area, Tag and Delete as 36px text buttons with their icons (44px under a coarse pointer), and Clear; Escape clears too. Plan, Area and Tag open the shared popover above the bar. Each change says what it did in one undo note ("2 are done.", "2 are planned for tomorrow.") with one Undo for all; Delete skips one time a series happens, and leaves a series' own row, which says so.
- **Names.** Each button is named by its action and the row's title ("Rename Read the lease"), each menu by "Actions for" and the title, each popover by what it does and the title.

### Landing and motion on the public pages
The signed-out site (`/`, `/login`, `/privacy`, `/terms`) is the one place Axiis moves for its own sake, and even there the motion is the Score's own: lines are ruled, beams slide onto them, the now line sweeps, an item is dragged onto a line, a day runs from morning to evening. Pieces of a score float behind the page at three depths, and sheets lift off it, but nothing bounces or glows, and nothing is drawn that the app does not draw: line forms, staves, ledger lines, barlines, and now.

**Widths.** Content sits in one column, the width between the gutters (`--gutter`: 16px on a phone, 4vw, 96px from 2400px) up to `--content-max` (1760px, growing past 2933px to at most 2160px), centred. Bands, the night section, the depth staves and the seams run the whole window. Round 2 let type and sheets grow with the window without end; at 2560 the headline was 188px and the Score a 2300px strip (`docs/landing-proportions.md`), so this column and the scale below replaced it.

**The public type scale.** One set of roles, each fluid from a phone to a wide screen and held to a ceiling after that, about 1.25 between steps from a 17px body at the widest. Tokens in `globals.css`; `e2e/landing.spec.ts` fails if any role is drawn past its ceiling at 1920, 2560 or 3440, or if prose runs past about 75 characters a line.

| Role | Token | At 375 | At 1440 | Ceiling | Used for |
|---|---|---|---|---|---|
| Display | `--fs-display` (from 900px also held to the column / 12.6 and 17svh) | 42px | 105px | 8rem (128px) | The headline |
| Numeral | `--fs-numeral` | 40px | 62px | 4rem | Tallies, Morning / Afternoon / Evening in the run |
| H2 | `--fs-h2` | 28px | 45px | 3.25rem | How it works, What it does today, Yours and only yours |
| H3 | `--fs-h3` | 22px | 31px | 2.0625rem | Movement titles, the run's title |
| Lead | `--fs-lead` | 17px | 20px | 1.3125rem | The hero's lead |
| Body | `--fs-body` | 15px | 17px | 1.0625rem | Section leads, movement bodies, the ledger, the public buttons |
| Small | `--fs-small` | 13px | 14px | 0.875rem | Key descriptions, tile words, the footer's links, tempo marks |
| Caption | `--fs-caption` | 12px | 13px | 0.8125rem | Terms under a button, bar numbers, key caps, small caps labels |

Small caps (`font-variant-caps: all-small-caps`, 0.1em tracking, 600, Ink Quiet) label the contents rail. The demos keep the app's own sizes (12 to 16px), since they are the app.

**The spacing scale.** 8px steps: `--sp-1` 8, `--sp-2` 16, `--sp-3` 24, `--sp-4` 32, `--sp-5` 48, `--sp-6` 64, `--sp-7` 96. Sections are spaced by `--section-y`, `clamp(4rem, 6vw, 7rem)`. A seam's staff has 32px either side. No half screen of the page, at 1440, 1920 or 2560 with motion on, is without a line of text (tested).

**Surfaces, top to bottom.** The hero and How it works on Music Paper; the movements on a band of Rail Paper with a fine grain (an inline SVG `feTurbulence` tile, a data URI, faint ink specks by day) and a Hairline Soft top edge; What it does today as a night section (`data-scheme="night"` re-declares the tokens on their night side whatever the theme, so it is the dark page by day; by night it is the page's own tone, set off by a Hairline Soft top edge and a paper-toned grain); the close as a lifted sheet pulled 96px up over the night section's foot; then the footer on Music Paper.
- **The sample Score shows more of the day, not wider hours:** 6 hours under 640px, 9 to 1000px, 12 to 1600px, 15 to 2200px, 18 to 3000px, 20 beyond, with made-up items across all twenty (`WIDEST` in `live-day.ts`). Labels and staff names step up from 1600px. A label is cut at the next beam or at the window's end, whichever is first.
- **Spreads, not a grid of cards.** From 960px each movement is a spread on a 12-column grid: its words (rehearsal mark and tempo, title, body, the keys its demo answers to) on an under sheet, and the demo on a sheet lifted over that sheet's edge. Sides alternate (text left for A, C, E) and each demo takes the width it needs: capture 7 of 12 columns, drag 7, done 8, focus 6, the month 9. Below 960px they stack, words over demo, with no under sheet. The tallies are tiles of different sizes (the count of shipped things 2 by 2, drawn as a tally kept in gates of five; the colours with their twelve dots; the days of grace with a ruler of fourteen days; nought trackers 2 by 1). The shipped list is two columns from 820px and three from 1400px.
- **The contents rail.** From 2400px, where the margin has room, the movements' letters and names stand in the left margin, held in view (sticky) while the movements pass, with an Ink tick that slides to the one being read. Legal pages set the title and draft note in a 26rem column, held while the 68ch prose beside it scrolls, the pair centred, from 1200px. The 404 and error pages use the same gutter.

**Principles.**
- **Motion says what the app does.** Every moving thing is a gesture or a state change Axiis has: ruling a staff, a beam arriving, the now line, a drag ghost settling into a dashed beam, a tick sweeping a beam hollow, Focus folding a day.
- **First paint is final.** The headline, the lead, the way in and the Score are drawn by the server in place. The headline never animates (it is the largest paint), and a section is held back only after script has seen it is below the fold (`src/features/landing/reveal.tsx`), so no script, a slow phone or a reader who jumps down never meets a blank page.
- **Compositor only.** Everything that moves on its own moves by `transform` and `opacity`. The now line rides a layer the width of its track and is moved by a share of its own width, so the sweep and the minute step never re-lay the page. Layout shift is 0 (measured).
- **No scroll-jacking.** Scrolling is the browser's. Depth layers and the run use CSS scroll-driven animations (`animation-timeline: scroll()`, `view()` and a named view timeline) where the browser has them; elsewhere they simply stand still. The run holds its stage with `position: sticky`; the reader's scroll speed is never changed.
- **Script says when, CSS moves.** One small client component on every public page (`PublicMotion`, `src/components/public/motion.tsx`) holds back sections below the fold, pauses loops that are off screen (`data-loop` gets `data-offscreen`), and, for a fine pointer only, sets `translate` on the hero's layers (`data-parallax`) and the demos' lamp and shadow (`data-glow`), at most once a frame. Nothing it writes changes layout.
- **Reduced motion is a complete page.** Under `prefers-reduced-motion: reduce` every keyframe, loop, reveal, glide, parallax and view transition is gone and the composition is the same, already drawn: the floating pieces stand where they are, the run is one still moment at 14:30 with all three line forms, tallies show their numbers. `e2e/landing.spec.ts` checks that nothing is running or held back and that the run is not a tall stretch to scroll through.

**Layers, far to near.** All `aria-hidden`, all behind the text (`z-index: -1` inside the hero's isolated stack).
1. **The depth staves:** a far staff (lines 44px apart, barred every 33vw) and a nearer fine one, the width of the window, in a layer one screen tall so a streaming hero never moves them.
2. **Floating pieces** (`HeroDrift`, `src/features/landing/drift.tsx`), from 900px, placed in the headline's own em so they keep to the open stretch right of "on one page." at every width: a staff fragment, a dashed beam, hollow beams, a barline and a final barline, ledger lines, a lone head, and the one verdigris piece, a now tick with its flag. Three depths: far (drawn at 38%, parts 10px from the pointer, lags the scroll by 30vh), middle (58%, 22px, 8vh) and near (78%, 38px, runs 14vh ahead of the scroll). Each piece bobs 3 to 7px over 9 to 17s.
3. **The sheets:** the hero Score's under sheet parts 14px against the pointer, the Score itself 7px with it, so the two read as separate paper.
4. **The seam:** along the top of the movements' band, a staff the width of the window is ruled in as it arrives and its three beams slide 8vw either way at their own rates while it crosses the screen. The other two seams went: the surfaces now change there instead.

**What moves, and how long.** All on the house curve `cubic-bezier(0.16, 1, 0.3, 1)` unless named.
| Moment | What | Timing |
|---|---|---|
| Arrival: staves | each staff line scales in from the left | 900ms, 120ms + 110ms a staff + 60ms a row |
| Arrival: beams | each beam slides 18px in and fades | 640ms, from 520ms, 65ms apart in staff order |
| Arrival: now | the now line and its flag sweep from the window's first hour to now, the flag fading in | 1.8s, `cubic-bezier(0.65, 0, 0.35, 1)`, from 450ms |
| The minute | the now line steps to the new minute | 700ms transition |
| The loop | the first Inbox chip lifts 3px and fades to 70% (a held chip, kept legible: its words hold 4.5:1 while it is held), its dashed verdigris ghost slides 28px onto Health with its time, settles as a dashed beam, and all goes back | every 14s from 3.2s; paused while the score is off screen |
| Headline staff | the five lines under "on one page." rule in from the left | 1100ms, 70ms apart |
| Sections | a held section rises 22px and fades in as it enters | 700ms fade, 900ms rise, 90ms between a movement's text and its demo |
| Section heads | each word rises out of its own clipped line, then a five-line staff is ruled in under the head | 1000ms, 70ms a word; staff 1100ms from 250ms |
| Bar numbers | a shipped line's number fades up 8px a beat after its line | 500ms fade, 700ms rise, 260ms after the line |
| Tallies | the four numbers (shipped lines, colours, days of grace, trackers; each read from the code) count up from nought the first time they come into view | 1400ms, ease out (`countAt` in `tally.tsx`) |
| Depth | a far staff drifts 38vh over the first screen of scroll, a nearer fine staff 18vh; the three layers of floating pieces 30vh, 8vh and -14vh; each rehearsal mark drifts 28px across its pass through the viewport | scroll-linked, linear |
| Floating | each piece bobs up and down, out of step with the others; paused off screen | 9s to 17s a swing, `ease-in-out`, alternate |
| Pointer | the floating layers and the hero's two sheets part from a fine pointer, each by its depth | 900ms `translate` transition, written once a frame |
| Seams | a staff the width of the window rules in from the left as it arrives; its beams slide 8vw times their rate across its pass | scroll-linked, linear |
| The run | as the reader scrolls a stage held for 260svh, now crosses 07:00 to 23:00: each beam fades from dashed to solid at its start and to hollow at its end, the clock flag rolls in quarter hours (a reel of times moved by `steps()`), Morning, Afternoon and Evening rise in and out, and under 640px the track follows now | scroll-linked over the run's `contain` range; a line form changes over 1.5% of it, a part of the day over 3% (`day-run-model.ts`) |
| A demo under the pointer | its sheet lifts 3px and a deeper shadow fades in; the shadow falls away from the pointer, and a 480px lamp of Sheet paper follows it | 500ms lift, 400ms shadow, 300ms lamp |
| The footer | a faint barline crosses the footer under the final barline; paused off screen | 60s, linear, endless |
| A captured line changing rows | choosing an example moves the item between its day's line, Any time and the Inbox (a named view transition); typing changes it in place, since a transition holds the page while it snapshots and would drop keys | 400ms |
| A beam moving in a demo | the beam glides to its new time | 280ms, none while a pointer holds it |
| Focus | kept rows move into place, folded rows fade out, the fold line fades in (view transitions) | 400ms move, 160ms out, 260ms in after 120ms |
| A change of public page | the old page fades and drops 8px, the new one rises 12px and fades in; the brand mark (`brand-mark`) moves on its own from where it was to where it is | out 140ms, in 260ms fade and 520ms rise from 100ms; mark 520ms |
| Day and night | the new theme is drawn in over the page from the left, the way the now line moves (a view transition of the root, clipped) | 620ms, `cubic-bezier(0.65, 0, 0.35, 1)` |
| The way in | its beam turns from dashed to solid and steps 3px on under the pointer; a press sinks 1px to 97%, letting go springs back | 220ms beam, 90ms press, 420ms spring `cubic-bezier(0.34, 1.56, 0.64, 1)` |
| The header | from the top of the page to 120px down, a pill of Sheet paper fades in behind the row and narrows to 64rem, the brand and the ends draw in with it, and a 1.5px Ink Secondary hairline under the letters fills with how far down the page is | scroll-linked over 0 to 120px; the hairline over the whole page |
| The letters | an Ink disc slides under the letter of the movement at 35% of the window's height (Paper text on it); hover takes a letter to 700 | 520ms `cubic-bezier(0.34, 1.3, 0.64, 1)`; 220ms weight |
| An in-page link | the page glides to the place (`scroll-behavior: smooth`, `scroll-margin-top` under the header), the address takes its hash without a jump (`pushState`), focus goes to its heading (`tabindex="-1"`, a ring only from the keyboard); there its words rise again, its staff is ruled in, and a movement's sheet lifts 6px and settles | 900ms rise, 60ms a word; staff 1000ms from 220ms; lift 1100ms |
| A movement under the pointer | its title goes from 500 to 600 (Bricolage Grotesque's weight axis) | 320ms |

**The live score.** The hero's Score is a made-up day laid around the visitor's own time (`useNowMinutes`, minute by minute): its beams are fixed in hours from the top of the current hour, so the same beam is always on now and the others always on their side of it, and only the clock words change. The server cannot know the visitor's clock, so it draws 11:20 and the browser moves to the real time once it is running. A 24-hour and 12-hour switch beside the caption redraws it on either clock, for this drawing only.

**The demos.** Each movement of the story (rehearsal marks A to E, a 30px box in Bricolage Grotesque with a 3px corner, and an italic tempo beside it: Presto, Andante, Fine, Tranquillo, Largo; all in `src/features/landing/sections.ts`) carries the thing itself, working, with nothing saved: capture read by the app's own `parseCapture` and `previewWords`; one beam that drags, resizes and answers the Score's keys (arrows a quarter hour, Shift and an arrow its end, Escape to cancel a drag); the done box on rows and a staff above them; Focus with its fold; and this month's grid with made-up marks, the Month's keys and a list of the day in focus or under the pointer. Each has a status line for what changed.

**The run** (`src/features/landing/day-run.tsx`) opens "How it works": a fixed day of made-up items on four lines (Work, Home, Health, Errands) on wall-clock hours, 07:00 to 23:00, on the reader's clock, with a sentence that says what the scroll does and a key of the three line forms under it. While it is held its stage sits under the header and its staves grow with the window's height (`clamp(60px, (100svh - 560px) / 4, 116px)`), so the held screen is filled. It is `role="group"` named by its head; the drawing is `aria-hidden`, since the hero's Score already lists a day for screen readers.

**The header** is sticky. At the top of the page it is a bare row (the brand, from 900px the letters A to E as links to the movements, the day and night switch and Sign in); once the page moves it is the pill described in the table. The letters are named "A Capture" and so on, the name in an `sr-only` span after the letter, so a voice user can say what they see. With reduced motion, or in a browser without scroll-driven animations, the pill is simply there at the row's width, and the progress hairline is not drawn.

**In-page links** (See it work, the letters, the rail) are handled by `PublicMotion`'s `anchors()`: only links whose target carries `data-anchor`, so the skip link and any other hash link keep the browser's behaviour. Under reduced motion the jump is instant and nothing plays on arrival; focus and the address are the same. Which movement is being read comes from `currentSection` (`sections.ts`, tested), read only when a section crosses the probe line (an `IntersectionObserver` with a 1% band at 35%), and is shown as `aria-current` and `--at` on every `data-sections` nav.

**The footer** runs the width of the window and opens on the final barline, then the name, one honest paragraph (free, no ads, no analytics, no trackers; export or delete from Settings) and two short link groups under Overline heads, the one place outside the rail and the More sheet that the Overline is used.

### Command Palette
A native `<dialog>` in Sheet, 560px wide, 12px radius, Dialog lift shadow, rising 8px with a 0.985 scale-in over 200ms. Options are 40px tall; the active option takes Verdigris Wash.

### Guide
All help lives in one place. The Guide is the palette's dialog (same Sheet, width, radius, lift and rise), titled Guide in Bricolage Grotesque 20px. It opens on the screen's own topics, each a section under a Hairline Soft rule with a 17px Bricolage Grotesque head (Capture words, Moving beams, Moving between days), then "What you see" on every screen (each kind's glyph, each line form, the words Inbox, Any time, Passed, Due and Left over, then What the colours mean: a dot is the area or tag it belongs to, None draws none, and no colour means late or done; with "Take the tour again"), then every keyboard shortcut. Capture words are a two-column definition list from 480px: the term in 13px Ink 500, the words in 13px Ink Secondary, with one specimen line set in a Hairline box on Paper.
- **Way in:** one Guide button per screen that has topics (Today and any day, Week, Month, Inbox), always the last control of the tool row under the page header (capture field, then any view switch), pushed to the row's right edge. Outline, 8px radius, a 16px circled question mark and the word Guide; 38px tall like the Score/List switch, 44px under a coarse pointer. `?` opens the same dialog on any screen, and the palette lists it as Guide. Screens without topics show no button; there `?` opens the shortcuts alone.
- **Never beside content:** nothing floats over the grid, a panel or a drag handle. The grid's keyboard paragraph stays in the page only as an `sr-only` description of every block and chip.
- **Dismissal:** Escape, Close, or a click on the backdrop; focus returns to the button.

## Do's and Don'ts

### Do:
- **Do** show an item's state with its mark: a ring, a tinted ring while live, a filled ring with a check once done.
- **Do** reserve Verdigris (`#066a5b`, dark `#47d3b8`) for now, a drag target, focus or selection, and the public Start with today.
- **Do** mark the current navigation item in Engraving Ink (its tick), not verdigris.
- **Do** draw structure with Hairline (26% ink) and Hairline Soft (10% ink), and close the end of a sequence with a `3px double` rule.
- **Do** set every time, count and date numeral in tabular figures.
- **Do** use the house curve `cubic-bezier(0.16, 1, 0.3, 1)` for movement, and drop the movement under `prefers-reduced-motion`.
- **Do** keep copy quiet and plain: sentence case, no exclamation marks, no guilt about overdue items ("Past due", never a count of days late; "For things that belong to the day but not to an hour."). One name for one thing: the pile with no day is the Inbox everywhere.

### Don't:
- **Don't** colour-code item types, or give an item a colour of its own; type is the glyph's head shape. An area's or a tag's colour is the person's choice from the palette, shown only as a dot beside its name.
- **Don't** add Verdigris, any hue near it, or a status red or green to the palette.
- **Don't** use verdigris for success, decoration, icons or headings.
- **Don't** add shadows to rows, staves or the ruled views; a list's card takes the one Raise shadow, and only floating layers (the palette, a dragged chip, a popover) are lifted further.
- **Don't** set controls, labels or metadata in Bricolage Grotesque.
- **Don't** add gradients beyond the ruled-line patterns that draw staves and dashes.
- **Don't** use exclamation marks, streaks, overdue reds or productivity-guru copy. One exception, by the lead's decision: a repeating task's Lately section may state its run as a plain fact in body text ("Done 3 times in a row"), beside its share ("22 of 30 in the last 30 days"). No streak badges, flames, counters that celebrate, animation, or guilt copy when it breaks. Its dots use the line forms: a hollow ring done, a dashed ring skipped, a small Ink Quiet dot not done.
