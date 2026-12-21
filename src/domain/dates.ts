// A study "day" is the local calendar date with a 3 a.m. rollover (DX N3),
// so studying at 00:30 still counts as the same night.

const ROLLOVER_H = 3;

/** A Date as its local 'YYYY-MM-DD'. */
export const isoDay = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
/** 'YYYY-MM-DD' as local noon. `new Date(day)` reads it as UTC midnight, which can land a day off. */
export const parseDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export function dayKey(d: Date | string): string {
  const t = new Date(d);
  t.setHours(t.getHours() - ROLLOVER_H);
  return isoDay(t);
}

export function addDays(day: string, n: number): string {
  const t = parseDay(day);
  t.setDate(t.getDate() + n);
  return isoDay(t);
}

export function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map((s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / 86400000);
}

/**
 * Answers per study day, and today's answers. Only answered items count: a graded mock saves its blank items
 * too (they score as wrong), but leaving a mock blank is not studying, so they neither start a day nor add to it.
 */
export function studyDays<T extends { at: string; chosen: unknown }>(attempts: readonly T[], today: string) {
  const days = new Map<string, number>();
  const todays: T[] = [];
  for (const a of attempts) {
    if (a.chosen === null) continue;
    const day = dayKey(a.at);
    days.set(day, (days.get(day) ?? 0) + 1);
    if (day === today) todays.push(a);
  }
  return { days, today: todays };
}

/** Consecutive study days ending today (or yesterday, so the streak survives until tonight). */
export function streak(days: { has(day: string): boolean }, today: string): number {
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/** A date for reading, e.g. "27 Nov 2026". */
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/** "Nov 29, 2026, 12:29 PM": for lists where several attempts can share a day. */
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
