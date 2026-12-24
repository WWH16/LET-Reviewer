// Where it snows. The snow moves by itself, so each screen that has it needs the button that stops it (WCAG 2.2.2).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['App.tsx', 'SignInScreen.tsx', '../features/home/Welcome.tsx'])('%s has the snow, and the button that hides it', (file) => {
  const screen = readFileSync(new URL(file, import.meta.url), 'utf8');
  expect(screen).toMatch(/<Snow [^>]*\/>/);
  expect(screen).toContain('<SnowToggle />');
});
