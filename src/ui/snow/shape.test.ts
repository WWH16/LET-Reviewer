// The shapes of the snow, and which cards it reaches.
import { expect, it } from 'vitest';
import { aside, covered, ice, outline } from './shape';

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

/** Points along the snow's surface itself, not the ones it bends at, and how thick the snow is there: over the card's top edge, or over its round corner. */
const surface = (snow: string, w: number, r: number) => {
  const [flat, ...curves] = snow.replace('Z', '').split('Q');
  let [x0, y0] = flat.split(/[A-Z ]/).slice(-2).map(Number);
  return curves.flatMap((q) => {
    const [cx, cy, x, y] = q.split(' ').map(Number);
    const curve = [0, 0.25, 0.5, 0.75, 1].map((t) => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y]);
    [x0, y0] = [x, y];
    return curve.map(([at, up]) => {
      const past = Math.max(0, r - at, r - (w - at));
      return { at, thick: r - Math.sqrt(r * r - past * past) - up };
    });
  });
};

it.each([165, 272, 1010])('snow lies thin on a card %i px wide, and never hangs over its edge', (w) => {
  for (const seed of [1, 4, 7, 10]) {
    const all = surface(outline(w, seed, 12), w, 12);
    for (const { at, thick } of all) {
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(w);
      expect(thick).toBeGreaterThan(-0.1);
      expect(thick).toBeLessThanOrEqual(7);
    }
    // It thins out along the round corners, and nowhere else is the card bare.
    expect(Math.max(...all.filter(({ at }) => Math.min(at, w - at) < 8).map((p) => p.thick))).toBeLessThan(3);
    expect(Math.min(...all.filter(({ at }) => Math.min(at, w - at) > 20).map((p) => p.thick))).toBeGreaterThan(1);
  }
});

it.each([1, 4, 7, 10])('has a fine surface of mounds and hollows all along, of different heights (seed %i)', (seed) => {
  const w = 1010;
  const all = surface(outline(w, seed, 12), w, 12);
  for (let from = 30; from < w - 130; from += 100) {
    const here = all.filter(({ at }) => at >= from && at < from + 100).map((p) => p.thick);
    expect(Math.max(...here) - Math.min(...here), `from ${from}`).toBeGreaterThan(2);
  }
  // The top of each bump, the small ones on a mound too: one in 40 pixels at least.
  const tops = all.filter(({ thick }, i) => i > 0 && i < all.length - 1 && thick > all[i - 1].thick && thick >= all[i + 1].thick).map((p) => p.thick);
  expect(tops.length).toBeGreaterThan(w / 40);
  expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(2);
});

it('lies the same way each time, and draws nothing wrong on a card that is hidden', () => {
  expect(outline(272, 1, 12)).toEqual(outline(272, 1, 12));
  expect(outline(272, 4, 12)).not.toEqual(outline(272, 1, 12));
  expect(outline(0, 1, 12)).not.toMatch(/NaN|Infinity/);
});

it('grows frost in from both edges of a corner, thickest in the corner, and the same way each time', () => {
  const frost = ice(5);
  const { needles, twigs, grains } = frost;
  expect(ice(5)).toEqual(frost);
  expect(needles + twigs + grains).not.toMatch(/NaN|Infinity/);
  // How far each point is from the corner, along the top and down the side.
  const points = (d: string) => [...d.matchAll(/([ML])(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ start: m[1] === 'M', x: -Number(m[2]), y: Number(m[3]) }));
  const starts = points(needles).filter((p) => p.start);
  expect(starts.every(({ x, y }) => x === 0 || y === 0)).toBe(true);
  const top = starts.filter(({ y }) => y === 0).map(({ x }) => x);
  const side = starts.filter(({ x }) => x === 0).map(({ y }) => y);
  for (const edge of [top, side]) {
    expect(edge.length).toBeGreaterThan(8);
    expect(Math.max(...edge)).toBeGreaterThan(90);
    expect(edge.filter((far) => far < Math.max(...edge) / 2).length).toBeGreaterThan(edge.length / 2);
  }
  const all = points(grains);
  expect(all.filter(({ x, y }) => x < 95 && y < 56).length).toBeGreaterThan(all.length / 3);
  // The needles stay in the card's padding, so none is behind a word: on a phone words start 14px in.
  expect(Math.max(...points(needles + twigs).map(({ x, y }) => Math.min(x, y)))).toBeLessThan(14);
});

it('moves a flake a little out of the way of the mouse, the nearer the more, and leaves the far ones alone', () => {
  const to = (x: number, y: number) => aside(x, y).match(/-?[\d.e-]+(?=px)/g)!.map(Number);
  // Straight away from the mouse, on every side of it.
  for (const [x, y] of [[40, 0], [-40, 0], [0, 40], [-30, -30], [30, -50]]) {
    const [right, down] = to(x, y);
    expect(right * y).toBeCloseTo(down * x);
    expect(right * x + down * y).toBeGreaterThan(0);
  }
  const moves = [1, 60, 120, 180, 199].map((x) => to(x, 0)[0]);
  expect(moves).toEqual([...moves].sort((a, b) => b - a));
  expect(moves[0]).toBeGreaterThan(20);
  expect(moves[0]).toBeLessThan(45);
  // No jump where it begins.
  expect(moves[4]).toBeLessThan(1);
  expect(aside(201, 0)).toBe('');
  expect(to(0, 0)).toEqual([0, 0]);
});
