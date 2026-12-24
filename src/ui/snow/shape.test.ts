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

/** Points along the snow's line itself, not the ones it bends at. */
const along = (d: string) => {
  let [x0, y0] = d.slice(1).split('Q')[0].split(' ').map(Number);
  return [...d.matchAll(/Q(\S+) (\S+) (\S+) ([^QZ]+)/g)].flatMap((m) => {
    const [cx, cy, x, y] = m.slice(1).map(Number);
    const curve = [0, 0.25, 0.5, 0.75, 1].map((t) => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y]);
    [x0, y0] = [x, y];
    return curve;
  });
};

it.each([0, 20, 165, 272, 1010])('snow on a card %i px wide stays on it, as deep as asked', (w) => {
  const snow = outline(w, 13, 1, 12);
  expect(snow).not.toMatch(/NaN|Infinity/);
  for (const [x, y] of along(snow)) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(w);
    expect(y).toBeGreaterThanOrEqual(-13);
  }
});

it.each([1, 4, 7, 10])('is a bank of mounds with no thin spots, that ends on the round corners (seed %i)', (seed) => {
  const at = along(outline(700, 13, seed, 12));
  const top = at.filter(([x, y]) => y < 0 && x > 20 && x < 680).map(([, y]) => -y);
  expect(Math.min(...top)).toBeGreaterThan(13 / 2);
  expect(Math.max(...top) - Math.min(...top)).toBeGreaterThan(3);
  // Its ends rest on the corners: nothing hangs down the sides of the card.
  const ends = at.filter(([x]) => x < 6 || x > 694).map(([, y]) => y);
  expect(Math.max(...ends)).toBeLessThan(12 * 0.75);
});

it('lies the same way each time', () => {
  expect(outline(272, 13, 1, 12)).toEqual(outline(272, 13, 1, 12));
  expect(outline(272, 13, 4, 12)).not.toEqual(outline(272, 13, 1, 12));
});

it('grows frost in from both edges of the top right corner, the same way each time', () => {
  const { stems, needles } = fern(120, 11);
  expect(stems + needles).not.toMatch(/NaN|Infinity/);
  expect(fern(120, 11)).toEqual({ stems, needles });
  // No two stems start in the same place, or they would make a knot there.
  const starts = [...stems.matchAll(/M(\S+) ([^L]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  expect(starts.length).toBeGreaterThan(4);
  expect(starts.every(([x, y]) => x === 120 || y === 0)).toBe(true);
  expect(starts.every(([x, y], i) => starts.every(([x2, y2], j) => i === j || Math.hypot(x - x2, y - y2) > 6))).toBe(true);
  // Every stem stays inside the square: none reaches back over the edges it grows from.
  const xs = [...stems.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  expect(xs.every(([x, y]) => x <= 120 && x >= 0 && y >= 0 && y <= 120)).toBe(true);
});
