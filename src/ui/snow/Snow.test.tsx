import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Fall } from './Snow';

// A phone hides every third one.
it.each([90, 60])('has near and far flakes in every part of the page, with %i of them', (n) => {
  const html = renderToStaticMarkup(<Fall />);
  const all = [...html.matchAll(/left:([\d.]+)%;width:([\d.]+)px/g)].map((m) => [Number(m[1]), Number(m[2])]).filter((_, i) => n === 90 || i % 3 < 2);
  expect(all).toHaveLength(n);
  for (const from of [0, 25, 50, 75]) {
    const wide = all.filter(([x]) => x >= from && x < from + 25).map(([, w]) => w);
    expect(Math.max(...wide), `the nearest from ${from}%`).toBeGreaterThan(5);
    expect(Math.min(...wide), `the farthest from ${from}%`).toBeLessThan(3);
  }
});

it('makes a few of the nearest flakes crystals, and the others dots', () => {
  const flakes = renderToStaticMarkup(<Fall />).split('<i ').slice(1).map((html) => ({ crystal: html.includes('<svg'), wide: parseFloat(html.split('width:')[1]) }));
  const [crystals, dots] = [flakes.filter((f) => f.crystal), flakes.filter((f) => !f.crystal)];
  expect(crystals.length).toBeGreaterThan(flakes.length / 20);
  expect(crystals.length).toBeLessThan(flakes.length / 4);
  expect(Math.min(...crystals.map((f) => f.wide))).toBeGreaterThan(Math.max(...dots.map((f) => f.wide)));
});

// Each new round of an animation wakes the page, which then restyles every flake.
it('starts new rounds on whole seconds only, so the page wakes once a second and not for each flake', () => {
  const html = renderToStaticMarkup(<Fall />);
  const times = [...html.matchAll(/animation-(?:duration|delay):([^;"]+)/g)].flatMap((m) => m[1].split(',').map(parseFloat));
  expect(times).toHaveLength(90 * 4);
  expect(times.filter((t) => !Number.isInteger(t))).toEqual([]);
});
