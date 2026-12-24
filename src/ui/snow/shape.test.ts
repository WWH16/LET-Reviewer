// The shapes of the snow, and which cards it reaches.
import { expect, it } from 'vitest';
import { covered, fern, outline } from './shape';

const box = (left: number, top: number, width: number) => ({ left, right: left + width, top });

it('reaches the cards with nothing over them', () => {
  // Stats: four numbers two by two, beside a chart as high as both rows.
  const [a, b, c, d, chart] = [box(0, 0, 100), box(112, 0, 100), box(0, 90, 100), box(112, 90, 100), box(224, 0, 300)];
  const all = [a, b, c, d, chart];
  expect(all.filter((x) => !covered(x, all))).toEqual([a, b, chart]);
});

it('leaves a card under another one dry, and one inside another', () => {
  const [first, second, inside] = [box(16, 100, 340), box(16, 260, 340), box(32, 120, 100)];
  const all = [first, second, inside];
  expect(all.filter((x) => !covered(x, all))).toEqual([first]);
});

it.each([0, 20, 165, 272, 1010])('snow on a card %i px wide stays on it, as deep as asked', (w) => {
  const { fill, edge } = outline(w, 13, 1, 12);
  const at = [...fill.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  expect(fill + edge).not.toMatch(/NaN|Infinity/);
  expect(Math.min(...at.map(([x]) => x))).toBeGreaterThanOrEqual(-1);
  expect(Math.max(...at.map(([x]) => x))).toBeLessThanOrEqual(w + 1);
  expect(Math.min(...at.map(([, y]) => y))).toBeGreaterThanOrEqual(-13);
});

it('lies the same way each time', () => {
  expect(outline(272, 13, 1, 12)).toEqual(outline(272, 13, 1, 12));
  expect(outline(272, 13, 4, 12)).not.toEqual(outline(272, 13, 1, 12));
});

it('grows frost out of the top right corner, the same way each time', () => {
  const { stems, needles } = fern(120, 11);
  expect(stems.startsWith('M120.0 0.0L')).toBe(true);
  expect(stems + needles).not.toMatch(/NaN|Infinity/);
  expect(fern(120, 11)).toEqual({ stems, needles });
  // Every stem stays inside the square: none reaches back over the edges it grows from.
  const xs = [...stems.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  expect(xs.every(([x, y]) => x <= 120 && x >= 0 && y >= 0 && y <= 120)).toBe(true);
});
