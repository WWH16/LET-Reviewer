# Christmas snow

**Why:** it is Christmas. The owner likes how Claude and Google Antigravity put snow in their apps and wants LET Prep to have its own.

**Goal:** the owner saw three live options and picked the third, the snowman streak, with two additions: "add a little frosts in there and also not just on home". So: flakes fall behind every page, snow lies on its top cards with a little frost, and on Home each day in a row builds a snowman on the Week streak card. After seeing it live, the owner asked for it on every screen before the app too: "not just inside but on the signup singin too".

**Non-goals:** no game (option 2), no sound, no new dependency, no setting that syncs, no other holidays.

**Anti-goals:**
- Snow that distracts while she answers a question.
- Snow or frost that makes a word harder to read, or that moves a card.
- A page with moving snow and no way to stop it.
- Winter code spread over twenty screens, so that it is hard to take out.

**Constraints:**
- The rules in `task.md`: import directions, one primary button per view, buttons start with a verb, no emoji, no exclamation marks, text at 4.5:1.
- The look of Antigravity's input box, which the owner sent a picture of after the mockup's thicker snow: "look at its surface". Pale blue snow with a thin blue line around it on cream, white on charcoal, 7px at the deepest. 90 flakes at most behind a screen.
- Moving content that starts by itself needs a button that stops it (WCAG 2.2.2).
- The host's Content-Security-Policy: pictures only from the app itself, `data:` and `blob:`.

**Approaches** (how the snow reaches every page):
- One layer in the app shell (picked). `App` draws the flakes once, behind every route, and finds the cards of the top row by itself. The screens do not change, the flakes do not start over when she opens another page, and taking the snow out is one folder and a few lines. It has to look again when a page changes, which an observer does. Sign in and Welcome come before the shell, so each holds the same layer and its button.
- A snow component in each screen's cards. Exact, but about twenty files change for something that shows five weeks a year.
- Plain CSS, a snow picture along the top of cards. No script, but the same mounds repeat on every card, and CSS cannot tell which card has nothing over it.

**Design:**
- **When:** December 1 to January 6, every year, by the device's date. Nothing has to be switched on or off.
- **Where:** every page with the header, every step of the sign-in screen (sign in, create account, the code, a new password), and the three Welcome steps. Not in a running quiz or mock exam, where she needs quiet. Not in print, and not on the two error pages.
- **Flakes:** over the whole window on every screen with snow, behind text and cards, and still there when the page scrolls. 90 of them, and a third fewer on a phone. At first, inside the app, they fell only in a band at the top, and the owner saw that as cut off. Each one's rounds end on whole seconds, so they end together: Chrome wakes the page, and restyles every flake, each time one ends. Most are dots with a soft edge. A few of the nearest are crystals that rock as they fall: on cream, dots alone looked like dust.
- **Snow on cards:** on each card with no other card over it: a thin layer that lies flat on the top edge, with a fine uneven surface of small mounds, and thins out to nothing along the round corners. It never hangs over the edge. On a phone's Home also on the Week streak card.
- **Frost:** on each card with snow, behind its words: fine needles of ice with twigs, in from both edges of the top right corner and closest together there, with grains, a little haze, and a line of ice on the edge itself. The same, smaller, in the bottom left corner. The needles stop 12px in, inside the card's padding, and the grains are faint, because words lie over them. Blue on cream; white on the dark countdown card and in dark mode.
- **Snowman:** a ball, a head, a face, a carrot nose, arms, a scarf, and on the seventh day a graduation cap. He stands on the Week streak card, and inside it on a phone. The card says what tomorrow adds.
- **Greeting:** Home says "Merry Christmas, Ana, LPT" through December, then "Welcome" again.
- **The mouse:** the owner asked to "make the snow interactive with the mouse slightly". Flakes within 200px of a moving mouse drift out of its way, 44px at most, and float back once it rests. Ten times a second at most, a script reads where the flakes are and gives the near ones a `transform`. A CSS transition makes the way smooth, so nothing runs while the mouse is still. A finger does nothing, because it scrolls. The snow and the frost on the cards do not react.
- **Hide snow:** an icon button on every screen with snow: in the header and on the sign-in screen beside the theme, and on Welcome at the end of the title's line. It takes away flakes, snow, frost and snowman, and the choice is kept on the device, like the theme.
- **Reduced motion:** no flakes fall; the snow still lies there. **High contrast:** none of it shows.
- It is all decoration: hidden from screen readers, and nothing in it takes a click.

**My calls, not the owner's:** the dates, the pages without snow, the button in the header in place of the mockup's place on Home, frost on the snowed cards only, the 90 flakes, the crystals among the flakes, and how far they go for the mouse. All were named to the owner or are one line to change.

**Left to the builder:** the size and strength of the frost on each surface, and how the header keeps one row at 320px with one more button.
