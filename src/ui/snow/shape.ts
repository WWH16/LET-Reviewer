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
const DEEP = 7;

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
  for (let x = w - r - 8, left = 0; x > r + 8; x -= 4 + rand() * 6, left--) {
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

/** Pixels from the mouse where a flake begins to give way, and how far one right beside it goes. */
const REACH = 200;
const GIVE = 44;

/** Where a flake goes that is `x` to the right of the mouse and `y` under it, as a CSS `transform`: a little out of its way. */
export function aside(x: number, y: number): string {
  const far = Math.hypot(x, y);
  if (far >= REACH) return '';
  const give = (GIVE * (1 - far / REACH)) / (far || 1);
  return `translate(${x * give}px, ${y * give}px)`;
}

/** Pixels the frost reaches along the top of a card, and down its side. `snow.css` fades it out over the same. */
const ALONG = 190;
const DOWN = 112;
/** Pixels of a needle from one bend, or twig, to the next. */
const STEP = 1.6;
/** Ice crystals branch at 60 degrees. */
const FORK = Math.PI / 3;

/**
 * Frost in the top right corner of a card, as SVG paths from that corner: left of it is negative, down is positive. As on
 * a window, needles of ice with twigs on them grow in from both edges, longer and closer together near the corner, and
 * grains lie between them. The needles stop where the card's padding does, so none is behind a word.
 */
export function ice(seed: number): { needles: string; twigs: string; grains: string } {
  const rand = seeded(seed);
  let needles = '';
  let twigs = '';
  let grains = '';
  for (const reach of [ALONG, DOWN]) {
    /** The point this far from the corner along the edge, and this far in from it. */
    const point = (along: number, deep: number) => at(reach === ALONG ? [-along, deep] : [-deep, along]);
    /** A needle, or a twig on one, or a twig on a twig. It bends a little on its way. */
    const grow = (along: number, deep: number, lean: number, length: number, level: number) => {
      let line = `M${point(along, deep)}`;
      for (let d = STEP; d < length && Math.min(along, deep) < 12; d += STEP) {
        lean += (rand() - 0.5) * 0.3;
        along += Math.sin(lean) * STEP;
        deep += Math.cos(lean) * STEP;
        line += `L${point(along, deep)}`;
        if (level < 2 && rand() < 0.7) grow(along, deep, lean + (rand() < 0.5 ? -FORK : FORK), (length - d) * (0.2 + rand() * 0.4), level + 1);
      }
      if (level) twigs += line;
      else needles += line;
    };
    for (let along = 3 + rand() * 4; along < reach; ) {
      const near = 1 - along / reach;
      grow(along, 0, near ** 2 * rand() * 0.7 + (rand() - 0.5) * 0.6, (6 + near ** 2 * 22) * (0.6 + rand() * 0.6), 0);
      along += 2 + rand() * 4 + (1 - near ** 3) * 12;
    }
  }
  // A line with no length and a round end is a dot.
  for (let i = 0; i < 450; i++) grains += `M${at([-ALONG * rand() ** 1.6, DOWN * rand() ** 1.6])}h0`;
  return { needles, twigs, grains };
}
