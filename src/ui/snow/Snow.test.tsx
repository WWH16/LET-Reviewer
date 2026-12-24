import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Fall } from './Snow';

it.each([30, 60])('has near and far flakes in every part of the page, with %i of them', (n) => {
  const html = renderToStaticMarkup(<Fall flakes={n} />);
  const all = [...html.matchAll(/left:([\d.]+)%;width:([\d.]+)px/g)].map((m) => [Number(m[1]), Number(m[2])]);
  expect(all).toHaveLength(n);
  for (const from of [0, 25, 50, 75]) {
    const wide = all.filter(([x]) => x >= from && x < from + 25).map(([, w]) => w);
    expect(Math.max(...wide), `the nearest from ${from}%`).toBeGreaterThan(3.2);
    expect(Math.min(...wide), `the farthest from ${from}%`).toBeLessThan(2.1);
  }
});
