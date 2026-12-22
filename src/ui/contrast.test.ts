// Checks the color pairs the app sets in Kiln's tokens against the WCAG contrast minimums, in both themes.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');
const css = read('./kiln/tokens.css');

/** Reads the `--name: #rrggbb` pairs from the first block that follows `selector`. */
function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((c) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** `color-mix(in srgb, a share%, b)`, as app.css mixes the study-day shades. */
const mix = (a: string, share: number, b: string) =>
  `#${channels(a)
    .map((c, i) => Math.round((c * share + channels(b)[i] * (100 - share)) / 100).toString(16).padStart(2, '0'))
    .join('')}`;

const light = block(':root, [data-theme="light"] {');
const darkOwn = block('[data-theme="dark"] {');
const themes = { light, dark: { ...light, ...darkOwn } };

it('reads the dark theme', () => {
  expect(Object.keys(darkOwn).length).toBeGreaterThan(50);
  expect(luminance(darkOwn.surface)).toBeLessThan(0.05);
});

describe.each(Object.entries(themes))('%s theme', (_, t) => {
  const pairs: [string, string, number][] = [
    ['ink', 'surface', 4.5],
    ['ink', 'surface-alt', 4.5],
    ['ink', 'surface-sunken', 4.5],
    ['ink-muted', 'surface', 4.5],
    ['ink-muted', 'surface-alt', 4.5],
    ['ink-muted', 'surface-raised', 4.5],
    ['accent-text', 'surface', 4.5],
    ['accent-text', 'surface-alt', 4.5],
    ['on-accent', 'accent', 4.5],
    ['on-accent', 'accent-hover', 4.5],
    ['ink-inverse', 'surface-inverse', 4.5],
    ['ink-inverse-muted', 'surface-inverse', 4.5],
    ['coral-text', 'surface-inverse', 4.5],
    ['coral', 'surface-inverse', 4.5],
    ['inverse-link', 'surface-inverse', 4.5],
    ['on-coral', 'coral', 4.5],
    ['accent-soft-ink', 'accent-soft', 4.5],
    ['plum-ink', 'plum-soft', 4.5],
    ['olive-ink', 'olive-soft', 4.5],
    ['notice-ink', 'notice-soft', 4.5],
    // Right and wrong answers, their notes, and the item map.
    ['success', 'surface', 4.5],
    ['success', 'success-soft', 4.5],
    ['danger', 'surface', 4.5],
    ['danger', 'surface-alt', 4.5],
    ['accent-text', 'retry-soft', 4.5],
    ['game-green', 'game-correct', 4.5],
    ['game-retry-ink', 'game-retry', 4.5],
    ['ink', 'game-correct', 4.5],
    ['ink', 'game-selected', 4.5],
    ['ink-muted', 'game-paper', 4.5],
    // Not text: the focus ring, and a checkbox's edge.
    ['focus', 'surface', 3],
    ['focus', 'surface-alt', 3],
    ['ink-muted', 'surface-raised', 3],
  ];
  it.each(pairs)('%s on %s', (fg, bg, min) => {
    expect(t[fg], fg).toBeDefined();
    expect(t[bg], bg).toBeDefined();
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });

  // Not text either: the edge that says there is a field, on its own fill, a card and the page. Kiln gives it border-strong.
  const edge = /\.kn-input,\n\.kn-select select \{\n  border-color: var\(--([\w-]+)\)/.exec(read('./app.css'))?.[1] ?? 'border-strong';
  it.each(['surface-raised', 'surface', 'surface-alt'])("a field's edge on %s", (bg) => {
    expect(ratio(t[edge], t[bg])).toBeGreaterThanOrEqual(3);
  });

  // The same for other edges and lines that say something: a step, a day, a box to type in, a bubble, a color, the scores.
  it.each(['.progress-mark', '.day-dot', '.otp-box', '.bubble', '.swatch > span', '.score-plot polyline'])('the edge of %s', (rule) => {
    const drawn = new RegExp(`\\n${rule} \\{[^}]*?\\b(?:border|box-shadow|stroke): [^;]*var\\(--([\\w-]+)\\);`).exec(read('./app.css'))?.[1] ?? '';
    for (const bg of ['surface-raised', 'surface', 'surface-alt']) expect(ratio(t[drawn], t[bg]), `${drawn} on ${bg}`).toBeGreaterThanOrEqual(3);
  });

  // The streak calendar sets day numbers in ink on each shade, and in on-accent on the fullest one.
  const shades = [...read('./app.css').matchAll(/--heat-[123]: color-mix\(in srgb, var\(--accent\) (\d+)%, var\(--surface\)\)/g)].map((m) => Number(m[1]));
  it('day numbers on the study-day shades', () => {
    expect(shades).toHaveLength(3);
    for (const s of shades) expect(ratio(t.ink, mix(t.accent, s, t.surface))).toBeGreaterThanOrEqual(4.5);
  });
});
