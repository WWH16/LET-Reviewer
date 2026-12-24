# Christmas Snow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From December 1 to January 6, snow falls behind every page, lies with a little frost on its top cards, and builds a snowman out of the week streak on Home.

**Architecture:** One layer in the app shell. `App` renders `<Snow />` between the header and the routes; it draws the flakes, finds the cards that have no card over them, and puts snow and frost into each by portal. No screen changes, except Home for the snowman and the greeting. All of it lives in `src/ui/snow/`.

**Tech Stack:** React 19, plain CSS on Kiln's tokens, inline SVG, Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-24-christmas-snow-design.md`

## Global Constraints

- Season: `12-01` to `01-06`, both included, by the study day (`dayKey`). Greeting: December.
- Text of the button: "Hide snow" and "Show snow". No emoji, no exclamation marks.
- Colors, light: `--flake #9fb3cb`, `--snow #ffffff`, `--snow-low #dce6f1`, `--snow-shade #c9d6e5`, `--snow-edge #9db0c7`. Dark: `#f3f7fc`, `#f7fafd`, `#ccd9e8`, `#b9c8da`, `transparent`.
- 30 flakes, 19 at 620px and narrower. Snow 13px at the deepest, 8px on a card under another.
- Everything is `aria-hidden` and `pointer-events: none`. Reduced motion: no flakes. High contrast and print: nothing.
- `src/ui/` imports only from `domain` and `ui`.
- One commit per task, straight to `main`, with explicit paths (another session works in `src/sync/`). No `Co-Authored-By` or "Generated with" lines. No push.

## Review Focus

- Snow hidden: nothing of it is left on the page, and no card has moved.
- A page that loads, filters or resizes: snow follows the cards that are on top now, with no console error and no loop.
- A running quiz or mock exam: no flakes and no button. Its results have both.
- A 320px phone, also offline, when the header holds one more icon: still one row, nothing cut off.
- A style that counts a card's children (`:last-child`): the snow is an extra child, so it must not match.

---

### Task 1: The season, and the choice to hide it

**Files:**
- Create: `src/ui/snow/season.ts`
- Test: `src/ui/snow/season.test.ts`

**Interfaces:**
- Produces: `inSeason(day: string): boolean`, `isDecember(day: string): boolean`, `showSnow(on: boolean): void`, `useSnow(): boolean` (in season and not hidden). Days are `YYYY-MM-DD`.

- [ ] **Step 1: Write the failing test**

```ts
it.each([
  ['2026-11-30', false], ['2026-12-01', true], ['2026-12-31', true],
  ['2027-01-01', true], ['2027-01-06', true], ['2027-01-07', false], ['2027-07-01', false],
])('snow on %s: %s', (day, snows) => expect(inSeason(day)).toBe(snows));
it('greets with Christmas in December only', () => {
  expect(isDecember('2026-12-31')).toBe(true);
  expect(isDecember('2027-01-01')).toBe(false);
});
```

- [ ] **Step 2: Run** `npx vitest run src/ui/snow`. Expected: FAIL, no such module.
- [ ] **Step 3: Implement**, the choice after the pattern of `src/ui/theme.ts`: key `let-snow`, value `off` while hidden and no key otherwise, reads and writes in `try`, a set of listeners behind `useSyncExternalStore`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** "Snow: the season, and the choice to hide it".

### Task 2: Flakes behind every page

**Files:**
- Create: `src/ui/snow/Snow.tsx`, `src/ui/snow/snow.css`
- Modify: `src/app/App.tsx` (render `<Snow />` after the header)

**Interfaces:**
- Consumes: `useSnow()`.
- Produces: `Snow()`, with no props. `App` renders it while `useSnow()` is true and `inExam(pathname)` is not.

- [ ] **Step 1: Port `Fall`** from the mockup as a private component: 30 flakes, 34 seconds for the slowest, one band of `17rem` that fades out over its lower half. It has no `top`, so it starts where the header ends, and `z-index: -1` in `#root`, which is a stacking context of its own.
- [ ] **Step 2: Write the rules** for 19 flakes on a phone, reduced motion, high contrast, print, and `#root:has(.quiz)`.
- [ ] **Step 3: Check in the browser:** Home, Quizzes, Stats and Settings have flakes behind text and cards; opening another page does not restart them; a running quiz and a mock exam have none.
- [ ] **Step 4: Commit** "Snow: flakes fall behind every page".

### Task 3: Hide snow

**Files:**
- Modify: `src/ui/snow/Snow.tsx`, `src/ui/snow/snow.css`, `src/ui/Icon.tsx`, `src/app/App.tsx`

**Interfaces:**
- Consumes: `showSnow`, `useSnow`, `inSeason`.
- Produces: `SnowToggle()`, null out of season. Icons `snow` (Lucide `Snowflake`, while it snows) and `no-snow` (`CloudSnow`, while hidden).

- [ ] **Step 1: Build it** after `ThemeToggle`: `aria-label` and `data-tip` say what a press does next. It goes before the theme button.
- [ ] **Step 2: Check in the browser:** a press takes the snow away and nothing moves; a reload keeps the choice; the header is one row at 320, 375, 701, 768, 1023 and 1100px, also with the offline icon.
- [ ] **Step 3: Commit** "Snow: a button in the header hides it".

### Task 4: Snow lies on the top cards

**Files:**
- Create: `src/ui/snow/shape.ts`
- Test: `src/ui/snow/shape.test.ts`
- Modify: `src/ui/snow/Snow.tsx`, `src/ui/snow/snow.css`, `src/ui/app.css` (`.start-card > :last-child > .row` becomes `.start-card > div:last-of-type > .row`)

**Interfaces:**
- Produces: `Box = { left; right; top; width }`, `covered(box: Box, boxes: Box[]): boolean`, `outline(w: number, deep: number, seed: number, r: number): { fill: string; edge: string }` (SVG paths; `0 0` is the card's top left corner, up is negative).

- [ ] **Step 1: Write the failing tests**

```ts
const box = (left: number, top: number, width: number) => ({ left, right: left + width, top, width });
it('finds what the snow can reach', () => {
  // Stats: four numbers two by two, beside a chart as high as both rows.
  const [a, b, c, d, chart] = [box(0, 0, 100), box(112, 0, 100), box(0, 90, 100), box(112, 90, 100), box(224, 0, 300)];
  const all = [a, b, c, d, chart];
  expect(all.filter((x) => !covered(x, all))).toEqual([a, b, chart]);
});
it('one card under another stays dry, cards side by side do not', …);
it.each([0, 20, 272, 1010])('snow on a card %ipx wide stays on it', (w) => {
  const { fill } = outline(w, 13, 1, 12);
  // Every number is finite, x from -1 to w + 1, y never above -13.
});
```

- [ ] **Step 2: Run** `npx vitest run src/ui/snow`. Expected: FAIL, no `shape`.
- [ ] **Step 3: Implement** `covered` (another box starts more than 1px higher and overlaps it from side to side) and port `outline` from the mockup, with `rest` and `topAt` folded in.
- [ ] **Step 4: Draw it.** `Snow` keeps a list of `[card, deep]`: every `main .tile` that shows, is not in a dialog, and is not covered, 13 deep; on Home also `.home-top > .tile` when covered, 8 deep. It looks again on each change of the page's elements (`MutationObserver` on `#root`, flushed before the paint) and of its size (`ResizeObserver`), and keeps the old list when nothing changed. Seeds are `1 + 3 * i`. A card with snow is `position: relative; isolation: isolate`, and the snow is behind its words.
- [ ] **Step 5: Run** the tests. Expected: PASS.
- [ ] **Step 6: Check in the browser** every route at 1280 and 390px: snow on the first row only, none cut off, no console error, and a filter, a tab or a resize moves it to the right cards.
- [ ] **Step 7: Commit** "Snow: it lies on the top cards of every page".

### Task 5: A little frost

**Files:**
- Modify: `src/ui/snow/shape.ts`, `src/ui/snow/shape.test.ts`, `src/ui/snow/Snow.tsx`, `src/ui/snow/snow.css`

**Interfaces:**
- Produces: `fern(span: number, seed: number): { stems: string; needles: string }`, SVG paths in a square `span` wide, out of its top right corner.

- [ ] **Step 1: Write the failing test:** the paths start at `span 0`, hold only finite numbers, and are the same for the same seed.
- [ ] **Step 2: Run** `npx vitest run src/ui/snow`. Expected: FAIL, `fern` is not exported.
- [ ] **Step 3: Implement** after the mockup's `frost`: stems fan out over a quarter turn and needles stand on them at 60 degrees. A radial gradient fades the strokes from the corner to nothing.
- [ ] **Step 4: Draw it** in each card with snow, behind the words. White on `.kn-inverse` and in dark mode, blue grey on cream.
- [ ] **Step 5: Run** the tests, then check in the browser that every word near a fern keeps 4.5:1, in both themes.
- [ ] **Step 6: Commit** "Snow: a little frost in the corner of a snowed card".

### Task 6: The snowman

**Files:**
- Create: `src/ui/snow/Snowman.tsx`
- Modify: `src/features/home/WeekStreak.tsx`, `src/ui/snow/snow.css`

**Interfaces:**
- Consumes: `useSnow()`, `streak()`.
- Produces: `Snowman({ day }: { day: number })`, null under one day, and `PARTS: string[]`: a snowball, a head, a face, a carrot nose, arms, a scarf, a graduation cap.

- [ ] **Step 1: Port `Snowman`** with one viewBox, `-14 8 92 84`. CSS puts it on the card, or at 620px and narrower inside it on a mound of its own.
- [ ] **Step 2: Say it in the card**, only while it snows: "Answer one question to start your snowman." with no streak, "Tomorrow: a carrot nose" once she has studied today, "Your snowman is complete." from day 7. A streak not kept today keeps its link.
- [ ] **Step 3: Check in the browser** days 0 to 8 at 1280, 621, 390 and 320px, also with a long name in the greeting.
- [ ] **Step 4: Commit** "Home: the week streak builds a snowman".

### Task 7: The greeting

**Files:**
- Modify: `src/features/home/Home.tsx`

- [ ] **Step 1: Use** `isDecember(today)`: "Merry Christmas, Ana, LPT", or "Merry Christmas, LPT" with no name.
- [ ] **Step 2: Commit** "Home: Merry Christmas through December".

### Task 8: Check it all, and the handoff notes

**Files:**
- Modify: `task.md` ("Last updated", "Where we left off", the test count, the Look line)

- [ ] **Step 1: Run** `npm run build` and `npm test` on a clean copy of `HEAD`. Expected: no type error, all tests pass.
- [ ] **Step 2: Check the built app** with the host's Content-Security-Policy: no refused resource.
- [ ] **Step 3: Take** before and after screens: Home and other pages, light and dark, laptop and phone.
- [ ] **Step 4: Commit** "Handoff notes: the Christmas snow". Ask before any push.
