// The shapes of the snow, worked out and not drawn by hand, so they fit a card of any width.

/** Where a card is on the screen. */
export interface Box {
  left: number;
  right: number;
  top: number;
}

/** True for a card with another one over it, or around it: no snow gets there. */
export const covered = (box: Box, all: readonly Box[]) => all.some((o) => o.top < box.top - 1 && o.left < box.right && o.right > box.left);

type Point = [x: number, y: number];
const at = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
/** A smooth closed line that goes from halfway between two points to halfway between the next two, and bends at each. */
const around = (p: Point[]) => {
  const half = (i: number) => at([(p[i][0] + p[(i + 1) % p.length][0]) / 2, (p[i][1] + p[(i + 1) % p.length][1]) / 2]);
  return `M${half(p.length - 1)}${p.map((q, i) => `Q${at(q)} ${half(i)}`).join('')}Z`;
};

/**
 * Snow on the top edge of a card `w` wide, as an SVG path. 0 0 is the card's top left corner, up is negative, and `r` is
 * the round of its corners. A soft bank of mounds, `deep` at the most and never thin, that rests on the round corners and
 * hangs over the edge in drips. Each `seed` has its own, the same every time, and a wider card has more of it.
 */
export function outline(w: number, deep: number, seed: number, r: number): string {
  const rand = seeded(seed);
  // Snow holds only where a corner is nearly level, and there the card is this much lower.
  const start = Math.min(r * 0.25, w / 2);
  const end = w - start;
  const corner = r - Math.sqrt(r * r - (r - start) ** 2);
  const top: Point[] = [[start, -deep * 0.65]];
  const low: Point[] = [[start, corner + 2]];
  for (let x = start + 12, i = 0; x < end - 12; x += 8 + rand() * 11, i++) {
    // Now and then a mound, and after it a hollow. Under them a drip, then back to the edge.
    if (x - top[top.length - 1][0] > 22 && rand() < 0.5) top.push([x, -deep * ((top.length % 2 ? 0.95 : 0.45) + rand() * 0.15)]);
    low.push([x, i % 2 ? deep * (0.25 + rand() * 0.5) : 0.5]);
  }
  top.push([end, -deep * 0.65]);
  low.push([end, corner + 2]);
  return around([...top, ...low.reverse()]);
}

/** A small seeded generator, so the frost and the flakes are the same each time. */
export function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stems of the frost, and pixels from one pair of needles to the next. */
const STEMS = 8;
const GROWTH = 3.4;

/**
 * Frost, as SVG paths in a square `span` wide, out of its top right corner. Stems fan out over the quarter turn, and
 * needles stand on them at 60 degrees, as ice crystals branch, with shorter ones on those. All get smaller on the way out.
 */
export function fern(span: number, seed: number): { stems: string; needles: string } {
  const rand = seeded(seed);
  const p = (x: number, y: number) => at([span - x, y]);
  let stems = '';
  let needles = '';
  for (let s = 0; s < STEMS; s++) {
    let a = ((s + 0.5) / STEMS) * (Math.PI / 2) + (rand() - 0.5) * 0.12;
    const bend = (rand() - 0.5) * 0.02;
    const length = span * (0.55 + rand() * 0.4);
    let x = 0;
    let y = 0;
    stems += `M${p(0, 0)}`;
    for (let d = GROWTH; d < length; d += GROWTH) {
      // It bends a little on its way, but never back over an edge.
      a = Math.min(Math.PI / 2, Math.max(0, a + bend + (rand() - 0.5) * 0.05));
      x += Math.cos(a) * GROWTH;
      y += Math.sin(a) * GROWTH;
      stems += `L${p(x, y)}`;
      const needle = (1 - d / length) * span * 0.17 * (0.5 + rand() * 0.7);
      for (const side of [-1, 1]) {
        const b = a + side * (Math.PI / 3 + (rand() - 0.5) * 0.14);
        needles += `M${p(x, y)}L${p(x + Math.cos(b) * needle, y + Math.sin(b) * needle)}`;
        for (let k = 0.3; needle > 7 && k < 0.9; k += 0.22) {
          const [nx, ny, short] = [x + Math.cos(b) * needle * k, y + Math.sin(b) * needle * k, needle * 0.32 * (1.1 - k)];
          needles += `M${p(nx, ny)}L${p(nx + Math.cos(a) * short, ny + Math.sin(a) * short)}`;
        }
      }
    }
  }
  return { stems, needles };
}
