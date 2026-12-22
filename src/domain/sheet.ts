import { KEYS, type Key } from './types';

/**
 * The printed answer sheet and its reader share this geometry. All numbers are millimetres, with the
 * origin at the centre of the top-left corner marker. Only proportions matter to the reader: the photo
 * is straightened from the four markers, so print scale and camera distance do not.
 */
export const SHEET = { w: 165, h: 145, mark: 5, r: 1.8 };
/** Six blocks of 25 rows fit the sheet. A longer exam prints, but cannot be scanned. */
export const MAX_SCAN_ITEMS = 150;
const ROWS = 25;
const BLOCK_W = 25.5;
const block = (n: number) => ({ x: 6 + Math.floor((n - 1) / ROWS) * BLOCK_W, y: 8 + ((n - 1) % ROWS) * 5.4 });

export const numberAt = (n: number) => ({ x: block(n).x + 3.5, y: block(n).y });
export const bubbleAt = (n: number, k: number) => ({ x: block(n).x + 8.5 + k * 4.6, y: block(n).y });
/** The four corner markers, clockwise from top-left, then the fifth mark that tells the top edge from the others. */
export const CORNERS: [number, number][] = [[0, 0], [SHEET.w, 0], [SHEET.w, SHEET.h], [0, SHEET.h]];
export const TOP_MARK: [number, number] = [SHEET.w / 2, 0];
/** Bare paper: the middles of the other three edges, and a step in from each corner marker, just past its sides. */
const CLEAR: [number, number][] = [
  [SHEET.w / 2, SHEET.h], [0, SHEET.h / 2], [SHEET.w, SHEET.h / 2],
  ...CORNERS.flatMap(([x, y]): [number, number][] => [[Math.abs(x - 4.5), y], [x, Math.abs(y - 4.5)]]),
];

// Reader tuning, on a 0 (paper) to 1 (marker black) scale, measured above the sheet's median bubble.
// Raise MARK if stray smudges read as answers; lower it if light pencil reads as blank.
const MARK = 0.35;
const WEAK = 0.18;

type Pt = [number, number];
type Project = (x: number, y: number) => Pt;
export type Image = { data: ArrayLike<number>; width: number; height: number };
export type SheetRead = { ok: true; answers: Record<string, Key | null>; unclear: number[] } | { ok: false };

type Answers = Readonly<Record<string, Key | null>>;
/**
 * The exam's answers after a scan: what the photo says, over what was entered by hand, so an answer stays where the photo
 * is not clear. One that only the scan before it gave (`last`) goes: that may have been another sheet.
 */
export const withScan = (now: Answers, read: Answers, last: Answers = {}): Record<string, Key | null> => ({
  ...Object.fromEntries(Object.entries(now).filter(([n, key]) => last[n] !== key)),
  ...read,
});

/** The projective map that sends each `from` point to its `to` point (four pairs). */
export function homography(from: Pt[], to: Pt[]): Project {
  const m: number[][] = [];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
    }
  }
  const h = m.map((row, i) => row[8] / row[i]);
  return (x, y) => {
    const d = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
  };
}

/**
 * The largest dark, solid, squarish blobs in the photo. The markers are the largest such shapes on the page.
 * ponytail: twelve leaves room for seven other large dark objects around the sheet. More in view than that can push
 * a marker out, and the photo is then rejected.
 */
function findBlobs(g: Uint8Array, w: number, h: number): Pt[] {
  let sum = 0;
  for (let i = 0; i < g.length; i++) sum += g[i];
  const dark = (sum / g.length) * 0.6;
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const minArea = (Math.max(w, h) / 200) ** 2;
  const blobs: { at: Pt; area: number }[] = [];
  for (let i = 0; i < g.length; i++) {
    if (seen[i] || g[i] >= dark) continue;
    let sp = 0, area = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack[sp++] = i;
    seen[i] = 1;
    while (sp) {
      const p = stack[--sp];
      const x = p % w, y = (p - x) / w;
      area++; sx += x; sy += y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < g.length && !seen[q] && g[q] < dark) {
          seen[q] = 1;
          stack[sp++] = q;
        }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const touchesEdge = x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1;
    if (area < minArea || area > w * h * 0.01 || touchesEdge || bw > bh * 1.8 || bh > bw * 1.8 || area < bw * bh * 0.6) continue;
    blobs.push({ at: [sx / area, sy / area], area });
  }
  return blobs.sort((a, b) => b.area - a.area).slice(0, 12).map((b) => b.at);
}

/**
 * Every choice of four blobs that makes a real four-cornered shape, each clockwise around its own centre. In a straight
 * scan the three top marks lie on one line, and a "sheet" with a flat corner there can pass every later check.
 */
function* quads(blobs: Pt[]): Generator<Pt[]> {
  for (let a = 0; a < blobs.length; a++)
    for (let b = a + 1; b < blobs.length; b++)
      for (let c = b + 1; c < blobs.length; c++)
        for (let d = c + 1; d < blobs.length; d++) {
          const four = [blobs[a], blobs[b], blobs[c], blobs[d]];
          const cx = four.reduce((t, m) => t + m[0], 0) / 4, cy = four.reduce((t, m) => t + m[1], 0) / 4;
          const angle = ([x, y]: Pt) => Math.atan2(y - cy, x - cx);
          four.sort((m, n) => angle(m) - angle(n));
          const sharp = four.every(([x, y], i) => {
            const [px, py] = four[(i + 3) % 4], [nx, ny] = four[(i + 1) % 4];
            const turn = (x - px) * (ny - y) - (y - py) * (nx - x);
            return turn > 0.3 * Math.hypot(x - px, y - py) * Math.hypot(nx - x, ny - y);
          });
          if (sharp) yield four;
        }
}

/**
 * Reads a photo or scan of the printed answer sheet. `img` is RGBA pixels (canvas `ImageData`).
 * One clear mark in a row is the answer, no mark is a blank (`null`), and anything else (two marks,
 * a faint mark) is listed in `unclear` and left unanswered: a wrong guess would silently change a score.
 */
export function readSheet(img: Image, count: number): SheetRead {
  const { width: w, height: h } = img;
  const g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = (img.data[i * 4] * 3 + img.data[i * 4 + 1] * 6 + img.data[i * 4 + 2]) / 10;
  if (count > MAX_SCAN_ITEMS) return { ok: false };

  /** Average brightness around a point of the sheet, given where the sheet lies in the photo. */
  const gray = (toPhoto: Project, x: number, y: number, r: number) => {
    let total = 0, n = 0;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        if (dx * dx + dy * dy > 5) continue;
        const [u, v] = toPhoto(x + (dx * r) / 2, y + (dy * r) / 2);
        const px = Math.round(u), py = Math.round(v);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        total += g[py * w + px];
        n++;
      }
    }
    return n ? total / n : 255;
  };

  // Letters, shaded bubbles and things on the table can pass for a marker, so try every four blobs. The photo may be
  // sideways or upside down, so try each turn too. The real four put the fifth mark exactly on a blob.
  const blobs = findBlobs(g, w, h);
  let best: { miss: number; ink: (x: number, y: number, r: number) => number } | null = null;
  for (const four of quads(blobs)) {
    for (let turn = 0; turn < 4; turn++) {
      const toPhoto = homography(CORNERS, four.map((_, i) => four[(i + turn) % 4]));
      const mean = (pts: Pt[]) => pts.reduce((s, [x, y]) => s + gray(toPhoto, x, y, 1.5), 0) / pts.length;
      const black = mean(CORNERS);
      const white = mean([[0, SHEET.h / 4], [0, (SHEET.h * 3) / 4], [SHEET.w, SHEET.h / 4], [SHEET.w, (SHEET.h * 3) / 4]]);
      if (white - black < 30) continue;
      const ink = (x: number, y: number, r: number) => (white - gray(toPhoto, x, y, r)) / (white - black);
      if ([...CORNERS, TOP_MARK].some(([x, y]) => ink(x, y, 1.5) < 0.5) || CLEAR.some(([x, y]) => ink(x, y, 0.8) > 0.3)) continue;
      const [tx, ty] = toPhoto(...TOP_MARK);
      const miss = Math.min(...blobs.map(([x, y]) => Math.hypot(x - tx, y - ty)));
      if (!best || miss < best.miss) best = { miss, ink };
    }
  }
  if (!best) return { ok: false };
  const { ink } = best;

  const rows = Array.from({ length: count }, (_, i) => KEYS.map((_, k) => ink(bubbleAt(i + 1, k).x, bubbleAt(i + 1, k).y, SHEET.r * 0.6)));
  // Most bubbles are empty, so the median is an empty bubble: outline, printed letter and all.
  const empty = rows.flat().sort((a, b) => a - b)[Math.floor((count * KEYS.length) / 2)];
  const answers: Record<string, Key | null> = {};
  const unclear: number[] = [];
  rows.forEach((row, i) => {
    const marked = row.flatMap((v, k) => (v - empty >= MARK ? [KEYS[k]] : []));
    const faint = row.some((v) => v - empty >= WEAK && v - empty < MARK);
    if (marked.length === 1 && !faint) answers[String(i + 1)] = marked[0];
    else if (marked.length === 0 && !faint) answers[String(i + 1)] = null;
    else unclear.push(i + 1);
  });
  return { ok: true, answers, unclear };
}
