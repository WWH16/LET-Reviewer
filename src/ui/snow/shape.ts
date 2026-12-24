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
/** A smooth line through the points, on from where the path is now. */
const through = (p: Point[]) => {
  let d = '';
  for (let i = 1; i < p.length - 1; i++) d += `Q${at(p[i])} ${at([(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2])}`;
  return `${d}L${at(p[p.length - 1])}`;
};

/** Pixels from one point of the snow to the next. */
const STEP = 4;

/**
 * Snow on the top edge of a card `w` wide, as SVG paths. 0 0 is the card's top left corner, up is negative, and `r` is
 * the round of its corners. Slow mounds with small bumps on them, `deep` at the most, that end in round shoulders and
 * hang a little over the edge. `seed` moves the mounds: cards differ, and each looks the same every time.
 */
export function outline(w: number, deep: number, seed: number, r: number): { fill: string; edge: string } {
  /** 1 along the card, and over its last `s` pixels down to 0 in a quarter circle. */
  const shoulder = (x: number, s: number) => {
    const d = Math.min(x, w - x);
    return d >= s ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / s) ** 2));
  };
  const top: Point[] = [];
  const low: Point[] = [];
  for (let i = 0; i <= Math.ceil(w / STEP); i++) {
    const x = Math.min(i * STEP, w);
    const lie = 0.52 + 0.27 * Math.sin(x / 61 + seed) + 0.16 * Math.sin(x / 27 + seed * 2.3) + 0.05 * Math.sin(x / 9 + seed * 4.1);
    const lip = 1.6 + 1.1 * Math.sin(x / 19 + 1) + 0.7 * Math.sin(x / 7);
    top.push([x, -Math.max(0.16, lie) * deep * shoulder(x, 14)]);
    low.unshift([x, r * (1 - shoulder(x, r)) + Math.max(0.6, lip * shoulder(x, 10))]);
  }
  const edge = `M${at([-0.5, r * 0.9])}Q${at([-1, 2])} ${at(top[0])}${through(top)}Q${at([w + 1, 2])} ${at([w + 0.5, r * 0.9])}`;
  return { edge, fill: `${edge}L${at(low[0])}${through(low)}Z` };
}
