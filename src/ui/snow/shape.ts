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
    low.push([x, i % 2 ? deep * (0.2 + rand() * 0.4) : 0.5]);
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

/** Stems of the frost, pixels from one pair of branches on them to the next, and from one pair of needles on those. */
const STEMS = 5;
const BRANCH = 7;
const NEEDLE = 3.5;
/** Ice crystals branch at 60 degrees. */
const FORK = Math.PI / 3;

/**
 * Frost, as SVG paths in a square `span` wide, in its top right corner. As on a window it comes in from both edges: one
 * stem out of the corner, and others from along each edge, that lean away from it. Each is like an arm of a snowflake:
 * branches with needles on them, short at both of its ends.
 */
export function fern(span: number, seed: number): { stems: string; needles: string } {
  const rand = seeded(seed);
  let stems = '';
  let needles = '';
  /** A branch, or a needle on one. */
  const line = ([x, y]: Point, a: number, length: number) => {
    needles += `M${at([x, y])}L${at([x - Math.cos(a) * length, y + Math.sin(a) * length])}`;
  };
  for (let s = 0; s < STEMS; s++) {
    /** -1 for the last one along the top, 0 in the corner, 1 for the last one down the side. */
    const along = (s / (STEMS - 1)) * 2 - 1;
    let x = span - Math.max(0, -along) * span * 0.3;
    let y = Math.max(0, along) * span * 0.3;
    /** Its direction: 0 is along the top, a quarter turn is down the side. */
    let a = (Math.PI / 4) * (1 + along * 0.72) + (rand() - 0.5) * 0.1;
    // Long ones between short ones.
    const length = span * (s % 2 ? 0.95 : 0.66) * (0.85 + rand() * 0.15) * (1 - Math.abs(along) * 0.3);
    stems += `M${at([x, y])}`;
    for (let d = BRANCH; d < length; d += BRANCH) {
      // It bends a little on its way, but never back over an edge.
      a = Math.min(Math.PI / 2, Math.max(0, a + along * 0.02 + (rand() - 0.5) * 0.05));
      x -= Math.cos(a) * BRANCH;
      y += Math.sin(a) * BRANCH;
      stems += `L${at([x, y])}`;
      const branch = Math.min(d * 0.55, (length - d) * 0.42) * (0.75 + rand() * 0.35);
      for (const b of [a - FORK, a + FORK]) {
        line([x, y], b, branch);
        for (let k = NEEDLE; k < branch; k += NEEDLE) {
          const from: Point = [x - Math.cos(b) * k, y + Math.sin(b) * k];
          const needle = Math.min(k, branch - k) * 0.5 + 0.6;
          line(from, b - FORK, needle);
          line(from, b + FORK, needle);
        }
      }
    }
  }
  return { stems, needles };
}
