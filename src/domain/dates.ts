// A study "day" is the local calendar date with a 3 a.m. rollover (DX N3),
// so studying at 00:30 still counts as the same night.

import { count } from './words';

const ROLLOVER_H = 3;

/** A Date as its local 'YYYY-MM-DD'. */
export const isoDay = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
/** 'YYYY-MM-DD' as local noon. `new Date(day)` reads it as UTC midnight, which can land a day off. */
export const parseDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** The date of a change made now to a version dated `old`: always later than it, also when this device's clock is behind, or the change would lose to the version it replaces. */
export const dateAfter = (now: string, old = ''): string => (old < now ? now : new Date(Date.parse(old) + 1 || now).toISOString());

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
 * Answers per study day. Only answered items count: a graded mock saves its blank items too (they score as wrong),
 * but leaving a mock blank is not studying, so they neither start a day nor add to it.
 */
export function studyDays(attempts: readonly { at: string; chosen: unknown }[]) {
  const days = new Map<string, number>();
  for (const a of attempts) {
    if (a.chosen === null) continue;
    const day = dayKey(a.at);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return days;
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

/** The quiz and exam clocks tick every second, so a longer step was not time at work: the phone slept, or the browser stopped the page. */
const LONGEST_TICK = 2000;
/** How much of the time since a clock's last tick counts: only time with the app on screen. */
export const tickMs = (ms: number, onScreen: boolean) => (onScreen ? Math.min(ms, LONGEST_TICK) : 0);

/** The minutes left at which a timed quiz or mock exam says so, for a screen reader. */
export const TIME_MARKS = [30, 10, 5, 1];
/** The last mark the time left went past, as in "5 minutes remaining". A mark as long as the whole time says nothing. */
export function timeWarning(leftMs: number, limitMs: number): string {
  const mark = TIME_MARKS.filter((m) => m * 60000 < limitMs && leftMs <= m * 60000).at(-1);
  return mark ? `${count(mark, 'minute')} remaining` : '';
}

/** A date for reading, e.g. "27 Nov 2026". */
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/** "Nov 29, 2026, 12:29 PM": for lists where several attempts can share a day. */
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
