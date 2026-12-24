# LET Reviewer: Task Handoff

**Last updated**: 2026-12-24
**Purpose**: pick up the build from another Claude account or session. Read this file first, then the documents under "Read these".

To resume, tell Claude: *"Read task.md and continue from the first unchecked item."*
Update the checkboxes and the "Where we left off" section at the end of every session.

## Read these

| File | What it holds |
|---|---|
| `docs/plans/let-reviewer-plan.md` | Product plan, Draft v1.3. Data model §4, import rules §5, mock exam §8, stack §9, visual design §13. |
| `docs/plans/frontend-plan.md` | Build order, steps F0–F9, with "done when" for each |
| `docs/reviews/audit-as-a11y-eng.md` | Accessibility rules (C1–C8, R1–R14). These are acceptance criteria. |
| `docs/reviews/audit-as-dx-eng.md` | Import and error message rules. Suggested error wording is here. |
| `docs/reviews/audit-as-structural-eng.md` | Layers, sync design, Supabase table |
| `docs/setup-supabase.md` | Accounts and sync: how to set them up, and what to do before other people use them |

The plans and reviews are from November 2026. Where they differ from the app, the app is right.

## Where we left off

- **Live:** https://let-prep.vercel.app, built by Vercel from `main`. A push goes live at once, so push only what is ready. An app that is already open keeps the old version until Update is pressed. Accounts are on there: a visitor signs in first.
- **Dark mode (2026-12-24):** Warm charcoal in place of Kiln's plum. Light mode did not change. Where the colors are: "Look", under Stack.
- **Christmas snow (2026-12-24):** From December 1 to January 6, every year, by the device's date. Flakes fall behind every page, and behind sign in and the Welcome steps. Those near a moving mouse drift out of its way, and float back once it rests. Snow and a little frost lie on the top cards. On Home the week streak builds a snowman, one part a day for seven days. Home says "Merry Christmas" through December. A snowflake button hides all of it on that device: it is in the header, on the sign-in screen, and on Welcome's title line. A running quiz or mock exam has none of it. It is all in `src/ui/snow/`, and only `App.tsx`, `SignInScreen.tsx`, `Welcome.tsx`, `Home.tsx`, `WeekStreak.tsx` and the snowflake in `Icon.tsx` know about it. To know when changing things: a screen with `<Snow />` needs `<SnowToggle />` too, because moving content needs a button that stops it (`src/app/snow.test.ts`). No snow animation uses `transform`, because that is how the mouse moves a flake. The flakes' times stay whole seconds, or Chrome wakes the page about fifty times a second. `Snow.tsx` finds the cards by itself (`CARDS`) and adds two drawings at the end of each card in the top row. So a style for the last part of a card must also match the part before them (`:has(+ .frost)` in `snow.css`), and a card must hold elements, not bare text. Words can lie over the frost, so its needles stop 12px in and its grains are faint: that keeps words at 4.5:1. In that season Go to is hidden from 1024 to 1099px, so that the header stays one row: Ctrl K still opens it. Checked in Chrome only: still to try on a real phone, and in Safari and Firefox.
- **Backend audit (2026-12-24):** The 21 findings of an audit of accounts, sync and the database are fixed, one commit for each fix or part of one. The live project has had all three SQL files since that day. To know when changing things: a record is checked when it comes in, from a backup or from the account (`src/domain/records.ts`), so a new kind of value must be allowed there first, or the app leaves the record out. Settings are saved through `saveSettings` only: it dates each setting and subject (`src/domain/settings.ts`), and two devices merge by those dates. A change to a record is dated after the version it replaces (`dateAfter`), whatever the clock says. What the account refuses stays on the device (`refused` in `src/sync/trigger.ts`), and Account says so. Every request goes through `src/sync/fetch.ts`: it gives up after a minute, and a refusal to renew the session signs no one out. Only Sign out closes the app. The changes to the design are at the top of `docs/superpowers/specs/2026-11-17-accounts-sync-design.md`. Checked in Chrome with a pretend account service in front of a real Postgres that had the three SQL files. On the live project only the database was checked: its rules, its rows (none changed), and that a visitor gets nothing.
- **Third audit (2026-12-23):** The 18 findings of a third audit of every screen are fixed, one commit for each fix or part of one. To know when changing things: live queries share their rows and the rows are frozen (`cache: 'immutable'` in `src/db/db.ts`), so copy an array before sorting it. Quiz and exam clocks count only the time on screen (`tickMs` in `src/domain/dates.ts`). The address of a quiz that has ended opens its results. A button that is busy or off for a moment is `aria-disabled`, not `disabled`, so it keeps the focus. The bars that stay on screen have room set aside for the focus (`scroll-padding` in `src/ui/app.css`): change it with a bar's height. A retake gives the same time per item as the exam before it (`retakeLimit`). With large text on a phone, rows and choices wrap and two lists go by their own width (`.attempts`, `.resume-cards`): check a new row at 375 px with the text at 200%. The first visit shows nothing until it is known that Welcome comes first. A message at the bottom of a phone can cover the buttons that end a form. So Sign-in and Welcome show theirs near the top, and New quiz and Subjects answer by the field instead (Undo paste, the new row). Checked in Chrome only: still to try on a real phone, in Safari and Firefox, and with a screen reader.
- **Second audit (2026-12-22):** The 20 findings of a second audit of every screen are fixed, one commit for each fix or part of one. To know when changing things: the host sends the security header in `vercel.json` and the dev server does not, so a new kind of picture, font or connection must be allowed there (`src/app/headers.test.ts`). A dialog calls `onClose` only for Escape and the cross; its buttons do their own work. A button that goes away when pressed hands the focus on (`src/ui/focus.ts`). An error under a field waits until the press under way is over (`FieldError`). A text field that saves as it is typed is a `SavedTextField`, and a whole number a `NumberField`. A quiz is saved, and listed in Unfinished, from its first answer. A timed quiz and a mock exam say the time left at the same minutes (`TIME_MARKS` in `src/domain/dates.ts`). A scan keeps the answers typed by hand (`withScan` in `src/domain/sheet.ts`). Fixed after it (2026-12-23): a subject card on Home goes by its own width, not the window's (`@container` in `src/ui/app.css`), so a long word stays in one piece. In results, an item far off the screen is not laid out and its height is a guess (`content-visibility`). So the last twelve are laid out from the start, for the Tab key, and nothing may scroll smoothly to an item. Checked in Chrome only: still to try on a real phone, in Safari and Firefox, with a screen reader, and the photo of a scanned sheet on the live site.
- **Audit fixes (2026-12-22):** The 21 findings of an audit of every screen are fixed, each in its own commits. To know when changing things: a save that fails says so on every screen (`src/db/saveError.ts`), and a browser that blocks storage gets its own screen. Settings, Exam has a switch for the single-key shortcuts. Windows high contrast has one block in `app.css`, before Print. On touch, the 44px come from `--tap` and `--size-field`. A hidden input is as large as its label. Home puts its sections in the order they are drawn, also on phones. `count()` in `src/domain/words.ts` writes every "1 item" and "2 items". Checked in Chrome only, with phones and high contrast emulated: still to try on a real phone, in Safari and Firefox, and with a screen reader.
- **Upgrades (2026-12-22):** On phones the four main screens are in a bar at the bottom, and Home puts the work left before the ways to study. A subject has one score on every screen (its part's last 150 answers), and a quiz left midway has none. Stats shows the pace in place of the week streak, which stays on Home, and mock results show the seconds per answered item. Fields have clear edges, switches a tick on the chosen part, and icons a 44px tap. New quiz has a button that opens Claude. The projected rating's code is gone. No screen states the LET's rules (passing average, minimum per part, weights, time per item): they can change, and the app is only a tool to review with. The 75% mark stays as a plain line, and the timers keep their default minutes. Answers to a removed quiz or question still count in every score.
- **Redesign (2026-12-20):** Kiln replaces Cloudflare's Kumo and everything built on it. A header in place of the side menu and the phone's tab bar, a Home that opens on the days to the LET and the week's streak, then the ways to study, then the work left beside a card per subject, Kiln cards, fields, answers and dialogs, Lucide icons. Light and dark.
- **Redesign (2026-11-15, second):** Dose replaced by Cloudflare's Kumo UI (`@cloudflare/kumo` 2.18.1, its precompiled stylesheet, no Tailwind). Side menu on laptop, bottom tab bar on phone. Colours: the pre-Kumo Dose palette (one green, wrong in grey) on Kumo's components. sloplint 0 FAIL; links 24/24, fields 14/14, handlers 109/109 kept.
- **Done:** F0–F9, accounts and sync, photo grading, three audits of every screen, and one of the backend. The type check, 344 tests and the production build pass.
- **Not done:** the open boxes under "After the first build". Most of them need a phone, a printer or the Supabase dashboard.
- **Next action:** the first open box there.

Installed versions: React 19.3, react-router-dom 7.18, Dexie 4.4, dexie-react-hooks 4.4, `@supabase/supabase-js` 2.119, Vite 8.3, TypeScript 7.0, Vitest 5.1, vite-plugin-pwa 2.0, `lucide-react` 1.94, `@fontsource-variable/bricolage-grotesque`, `@fontsource-variable/dm-sans` and `@fontsource/ibm-plex-mono` 5.3 (bundled). Node 26, npm 11.

## Stack (decided)

- React + Vite + TypeScript, PWA through `vite-plugin-pwa`
- Dexie (IndexedDB) is the source of truth. Screens read and write it only.
- Hash router (`react-router-dom`), so no Vercel rewrite is needed
- Plain CSS on Kiln's tokens and `kn-` component classes. No Tailwind, no state library.
- Look: **Kiln is the source of truth.** `src/ui/kiln/tokens.css` and `src/ui/kiln/kiln.css` are Kiln's published files, kept as they are, less its Google Fonts import (the app is offline, and its Content-Security-Policy allows only its own fonts). To update Kiln, replace those two files. `src/ui/app.css` holds only page layout and the screens Kiln has no component for, on Kiln's tokens, and one change of color: dark mode is warm charcoal (2026-12-24), not Kiln's plum. Those values are at the top of `app.css`; the browser bar's copy of them is in `theme.ts` and `public/boot.js`. `src/ui/contrast.test.ts` checks the color pairs in both themes, and names any plum that a new Kiln brings back. Icons: Lucide. Fonts: Bricolage Grotesque (headings, figures), DM Sans (text), IBM Plex Mono (timers, counts, eyebrows), bundled.
- Vercel static hosting. Supabase holds the accounts (email and password, with a 6-digit code to confirm) and a copy of each account's records in one `docs` table. With no keys set there are no accounts, and everything stays on the device.
- No server code in v1

## Rules to keep

1. **Import directions.** `src/domain/` imports nothing. `src/db/` imports `domain`. `src/ui/` imports only `domain` types. `src/features/` imports `domain`, `db`, `ui`. `@supabase/supabase-js` is imported only in `src/sync/`, and the rest of the app reaches it through `src/sync/trigger.ts` (`boundary.test.ts` checks both).
2. **Derived, never stored:** whether an attempt was correct, and review cards (Leitner). Both are worked out from attempts and the question's current answer.
3. **IDs:** the app assigns question IDs at import (`rc-` + slug of `sourceRef`, `ai-` + hash of the stem). Attempts and mock exams use `crypto.randomUUID()`. A mock exam's `GE-1115-A` is a display `label`, not its ID.
4. **Synced records** (questions, mock exams, settings) carry `updatedAt` and a `deleted` flag. Attempts are only ever added. The one change: a discarded quiz takes its answers out of their take, and that dates them (`updatedAt`).
5. **Kiln, as published.** One primary (rust) button per view. Sizes follow one ladder, set at the top of `src/ui/app.css`: page title, section, card, text, note. Kiln's token sizes are maximums, so the app takes the lower steps; pick a size by its place in the ladder, never by eye. The dark surface is for the countdown on Home and for toasts. State is always shown by an icon and words as well as color. Text pairs keep 4.5:1. Sentence case; buttons start with a verb; a middle dot separates facts; no emoji and no exclamation marks. Right answers read "Correct", wrong ones "Not quite" with the answer.
6. **No review-center content in the repo.** Development uses `src/domain/sample-questions.json`, which holds original items only.
7. **No screen states the LET's rules:** the passing average, the minimum per part, the weights, the time per item. They can change, and the app is only a tool to review with.
8. **Commit after each completed task.** One commit per finished step (F0, F1, ...), made after the step is verified. No `Co-Authored-By` or "Generated with" lines in the commit message. Tick the step's boxes in this file in the same commit. This folder is its own git repository on branch `main`.

## Checklist

F0 to Verify are the record of the first build (November 2026). Screens and names have changed since: today's routes are in `src/app/App.tsx`.

### F0. Scaffold
- [x] `package.json`, install dependencies
- [x] `tsconfig.json`, `vite.config.ts` (React + PWA plugin, `registerType: 'prompt'` so updates wait for the next launch), `index.html`, `.gitignore`
- [x] App icons (`public/icon-180.png`, `icon-192.png`, `icon-512.png`), black with a white outlined square
- [x] `.claude/launch.json` for the dev server on port 5173
- [x] `src/app/main.tsx`, `App.tsx` with hash routes: `/`, `/drill`, `/session`, `/review`, `/mock`, `/mock/:id`, `/mock/:id/print`, `/mock/:id/entry`, `/mock/:id/results`, `/progress`, `/bank`, `/bank/import`, `/bank/:id`, `/settings`, `/states`
- [x] Shell: skip link, header, bottom navigation, focus moves to each screen's `<h1>` on route change
- [x] Deploy to Vercel: https://let-prep.vercel.app

### F1. Design system
- [x] `src/ui/tokens.css`: five color tokens (light only), spacing scale, Geist fonts, focus ring, 44 px tap targets
- [x] Base pieces: buttons, Chip, ChoiceGroup (real radio group in a `fieldset`), Dialog (native `<dialog>`), StatusRegion (`role="status"`)
- [x] `/states` page showing every state
- [x] Check every token pair with a contrast tool (`src/ui/contrast.test.ts`)

### F2. Domain (`src/domain/`)
- [x] `types.ts`: Question, Attempt, MockExam, Settings
- [x] `let-config.ts`: parts, weights, item counts, time limits, sub-areas with stable ids
- [x] `ids.ts`: slug and hash IDs
- [x] `validate.ts`: tolerant parsing (strip fences, recover a cut-off list), shape detection (questions / backup / answer sheet), per-item validation, nearest sub-area suggestion
- [x] `leitner.ts`: boxes 1–5, intervals 1, 2, 4, 8, 16 days, cards derived from attempts
- [x] `scoring.ts`: accuracy by area and sub-area, projected rating, 75% and 50% rules, weakest topics
- [x] `examDraw.ts`: proportional draw by sub-area weight, shortfall fill, no repeats, exam label
- [x] `prompts.ts`: Templates A, B, C filled in from the config
- [x] `sample-questions.json`: 10–20 original items
- [x] `domain.test.ts`: validator, IDs, Leitner, draw, scoring, and a check that `domain` imports no other layer

### F3. Local database (`src/db/`)
- [x] `db.ts`: Dexie stores `questions`, `attempts`, `mockExams`, `settings`, `meta`
- [x] Repository functions, "Load sample questions"
- [x] `backup.ts`: versioned envelope export, restore with version check (replace, not merge)

### F4. Bank and first run
- [x] Import screen: paste box, paste-from-clipboard, file picker, preview ("48 new, 2 skipped, 2 errors"), commit
- [x] Bank list: search, queues (Needs key, Unverified, Flagged), edit screen
- [x] First-run Home: "Add your first questions", Copy Template A, Load sample questions

### F5. Drill loop
- [x] Drill setup: area, sub-area, topic, count, source filter, Copy prompt
- [x] Session: question, Check answer, feedback, explanation, Next, Flag, Key looks wrong, eliminate
- [x] Keyboard shortcuts (A–D, 1–4, Enter, F), scoped and switchable
- [x] Results inside the session

### F6. Settings, backup, offline
- [x] Settings: level, major, exam date, timer, text size, shortcuts, strict sheet
- [x] Export and restore with a preview dialog
- [x] `navigator.storage.persist()` and its status
- [x] Service worker precaches the app; a reload with the server stopped loads from cache (tested in preview build). The test on a real phone is under "After the first build".

### F7. Review and Progress
- [x] Review queue from due cards, Quick 10
- [x] Home: reviews due, projected rating, countdown, streak, backup reminder
- [x] Progress: accuracy tables, weakest five topics, Copy my weak topics

### F8. Mock exam, digital
- [x] Setup with availability check and the half-length, 25-item, and include-AI fixes (25-item Short length added for small banks)
- [x] Booklet, answer sheet (side panel on laptop, bottom drawer on phone), strict sheet option
- [x] Timer with milestone announcements, auto-save, pause while the app is closed
- [x] Submit dialog ("Keep answering" is the default), grading into attempts
- [x] Results: score, rule check, checking the paper with filters, pacing checkpoints

### F9. Mock exam, printed
- [x] Print styles for A4, Letter, Folio; 1 or 2 columns; large print
- [x] Answer sheet with corner markers and the exam label in large text (no QR code in v1)
- [x] Optional answer key page
- [x] Tap-entry grading with Blank, Back, and a count before grading

### Verify
- [x] `npx tsc --noEmit` passes
- [x] `npx vitest run` passes
- [x] `npx vite build` passes
- [x] Click through every screen in the browser at phone width (375 px): no overflow, no console errors. Light and dark checked.

### After the first build
- [x] Phase 2b: accounts and sync with Supabase (2026-11-17). Where the keys are set, a visitor signs in first (2026-11-25).
- [x] Phase 3c: photo grading (2026-11-16), in the app itself (`src/domain/sheet.ts`), not through Claude chat
- [x] The live database has all three SQL files (2026-12-24). The limits file had not been run before that day either. No row changed, a visitor gets nothing, and the Security Advisor shows only the warnings that `docs/setup-supabase.md`, part 2, says to expect.
- [ ] Run the tests before a push goes live. `npm run build` checks the types and builds, but it runs no tests, so a push with a failing test still goes live.
- [ ] Email for new accounts (**needs you**: the Supabase dashboard). Supabase's own sender is for testing and sends only a few emails an hour, so new people may get no code. A free project also pauses after a week of little use. Steps: `docs/setup-supabase.md`, part 6.
- [ ] A real phone (**needs you**): Android, and Safari on an iPhone. Install it, study in airplane mode, sync after, and scan a printed sheet on the live site. Then Firefox and a screen reader.
- [ ] A real print on Folio paper (**needs you**: a printer; DX R9)

## Open decisions (need you or the user)

1. A domain of your own, or stay on `let-prep.vercel.app`. What is saved on a device belongs to the address, so after a move each person signs in again or restores a backup. Decide before many people use it.
2. Whether review-center questions may be stored in her private cloud account, or only her answers and progress. As built, the questions go there too.

## Commands

```bash
npm run dev
```

```bash
npx vitest run
```

```bash
npm run build
```
