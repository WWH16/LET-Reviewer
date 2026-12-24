# Christmas snow

**Why:** it is Christmas. The owner likes how Claude and Google Antigravity put snow in their apps and wants LET Prep to have its own.

**Goal:** the owner saw three live options and picked the third, the snowman streak, with two additions: "add a little frosts in there and also not just on home". So: flakes fall behind every page, snow lies on its top cards with a little frost, and on Home each day in a row builds a snowman on the Week streak card.

**Non-goals:** no game (option 2), no sound, no new dependency, no setting that syncs, no other holidays.

**Anti-goals:**
- Snow that distracts while she answers a question.
- Snow or frost that makes a word harder to read, or that moves a card.
- A page with moving snow and no way to stop it.
- Winter code spread over twenty screens, so that it is hard to take out.

**Constraints:**
- The rules in `task.md`: import directions, one primary button per view, buttons start with a verb, no emoji, no exclamation marks, text at 4.5:1.
- The look of the approved mockup: white snow with a thin blue grey edge on cream, soft white on charcoal, 30 flakes at most, 13px of snow at the deepest.
- Moving content that starts by itself needs a button that stops it (WCAG 2.2.2).
- The host's Content-Security-Policy: pictures only from the app itself, `data:` and `blob:`.

**Approaches** (how the snow reaches every page):
- One layer in the app shell (picked). `App` draws the flakes once, behind every route, and finds the cards of the top row by itself. The screens do not change, the flakes do not start over when she opens another page, and taking the snow out is one folder and a few lines. It has to look again when a page changes, which an observer does.
- A snow component in each screen's cards. Exact, but about twenty files change for something that shows five weeks a year.
- Plain CSS, a snow picture along the top of cards. No script, but the same mounds repeat on every card, and CSS cannot tell which card has nothing over it.

**Design:**
- **When:** December 1 to January 6, every year, by the device's date. Nothing has to be switched on or off.
- **Where:** every page with the header. Not in a running quiz or mock exam, where she needs quiet, and not on the sign-in and welcome screens, which have no header and so no button to stop it. Not in print.
- **Flakes:** a band from the header to about the foot of the first cards, behind text and cards. Fewer on a phone.
- **Snow on cards:** on each card with no other card over it. On a phone's Home also on the Week streak card, thinner, as in the mockup.
- **Frost:** a small fern in the top right corner of each card with snow, behind its words. White on the dark countdown card and in dark mode; a faint blue grey on cream, where white does not show.
- **Snowman:** a ball, a head, a face, a carrot nose, arms, a scarf, and on the seventh day a graduation cap. He stands on the Week streak card, and inside it on a phone. The card says what tomorrow adds.
- **Greeting:** Home says "Merry Christmas, Ana, LPT" through December, then "Welcome" again.
- **Hide snow:** an icon button in the header beside the theme, on every page with snow. It takes away flakes, snow, frost and snowman, and the choice is kept on the device, like the theme.
- **Reduced motion:** no flakes fall; the snow still lies there. **High contrast:** none of it shows.
- It is all decoration: hidden from screen readers, and nothing in it takes a click.

**My calls, not the owner's:** the dates, the pages without snow, the button in the header in place of the mockup's place on Home, and frost on the snowed cards only. All were named to the owner or are one line to change.

**Left to the builder:** the size and strength of the frost on each surface, and how the header keeps one row at 320px with one more button.
