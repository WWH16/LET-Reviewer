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

/** Pixels of snow at the deepest. */
const DEEP = 9;

/**
 * Snow on the top edge of a card `w` wide, as an SVG path. 0 0 is the card's top left corner, up is negative, and `r` is
 * the round of its corners. A thin layer that lies on the edge and thins out along both round corners, with a surface of
 * small uneven mounds. Each `seed` has its own, the same every time, and a wider card has more of it.
 */
export function outline(w: number, seed: number, r: number): string {
  const rand = seeded(seed);
  // Its surface, from the right to the left. At both ends it goes on in the line of the round corner.
  const top: Point[] = [[w - r, -r / 4]];
  let mound = rand();
  for (let x = w - r - 8, left = 0; x > r + 8; x -= 5 + rand() * 7, left--) {
    // A few points on a mound, then a few in a hollow, each a little higher or lower than the last.
    if (left < 1) {
      mound = mound > 0.5 ? rand() * 0.4 : 0.6 + rand() * 0.4;
      left = 2 + rand() * 3;
    }
    top.push([x, -DEEP * (0.2 + mound * 0.5 + rand() * 0.3) * Math.min(1, x / 30, (w - x) / 30)]);
  }
  top.push([r, -r / 4]);
  const end: Point = [r * 0.4, r * 0.2];
  const bends = top.map((p, i) => `Q${at(p)} ${at(i + 1 < top.length ? [(p[0] + top[i + 1][0]) / 2, (p[1] + top[i + 1][1]) / 2] : end)}`);
  // Under it, the card's own edge from the left to the right.
  return `M${at(end)}A${r} ${r} 0 0 1 ${r} 0H${w - r}A${r} ${r} 0 0 1 ${at([w - end[0], end[1]])}${bends.join('')}Z`;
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
