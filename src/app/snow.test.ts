// Where it snows. The snow moves by itself, so each screen that has it needs the button that stops it (WCAG 2.2.2).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['App.tsx', 'SignInScreen.tsx', '../features/home/Welcome.tsx'])('%s has the snow, and the button that hides it', (file) => {
  const screen = readFileSync(new URL(file, import.meta.url), 'utf8');
  expect(screen).toMatch(/<Snow [^>]*\/>/);
  expect(screen).toContain('<SnowToggle />');
});

it('snows over the whole window on every screen, also when the page scrolls', () => {
  const css = readFileSync(new URL('../ui/snow/snow.css', import.meta.url), 'utf8');
  const layers = [...css.matchAll(/([^{}]*\.fall) \{([^}]*)\}/g)].filter((m) => !m[2].includes('display: none'));
  expect(layers).toHaveLength(1);
  expect(layers[0][2]).toMatch(/position: fixed;\s+inset: 0;/);
  expect(layers[0][2]).not.toMatch(/height|mask/);
});

// An animation wins over an inline style, so the flakes would no longer give way to the mouse.
it('leaves `transform` to the mouse: no snow animation uses it', () => {
  const css = readFileSync(new URL('../ui/snow/snow.css', import.meta.url), 'utf8');
  const frames = css.match(/@keyframes[^@]*?\n\}/g)!;
  expect(frames).toHaveLength(2);
  expect(frames.join()).not.toContain('transform');
});
