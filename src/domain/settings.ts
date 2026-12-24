// Her settings are one record in her account, and two devices can each change some of them before they meet. So every
// setting, and every one of her subjects, keeps the date it was last changed, and a merge takes the newest of each.

import { dateAfter } from './dates';
import { DEFAULT_SETTINGS, type Area, type Settings } from './types';

const NEVER = DEFAULT_SETTINGS.updatedAt;
const AREAS = Object.keys(DEFAULT_SETTINGS.subjects) as Area[];
/** What is about the record itself, and the subjects, which are dated one by one. */
const APART = ['id', 'updatedAt', 'deleted', 'changedAt', 'subjects'];

type Dates = Record<string, string>;
const fields = (s: Settings) => Object.keys(s).filter((k) => !APART.includes(k)) as (keyof Settings)[];
const subjectsIn = (s: Settings, area: Area) => s.subjects?.[area] ?? [];
const subjectKey = (area: Area, id: string) => `subjects/${area}/${id}`;

/** What each setting and subject holds, by the name it is dated under. */
const entries = (s: Settings): Record<string, unknown> => ({
  ...Object.fromEntries(fields(s).map((k) => [k, s[k]])),
  ...Object.fromEntries(AREAS.flatMap((area) => subjectsIn(s, area).map((x) => [subjectKey(area, x.id), x.name]))),
});

/** The date of each. Settings saved before these dates were kept count as changed when they were saved. */
const datesOf = (s: Settings): Dates => s.changedAt ?? Object.fromEntries(Object.keys(entries(s)).map((k) => [k, s.updatedAt]));

/**
 * `next` with its own date on everything that differs from `before`. A removed subject keeps its date.
 * ponytail: for good, at about 80 bytes each; drop the oldest should a settings row ever near its 48,000 characters.
 */
export function dated(before: Settings, next: Settings): Settings {
  const [was, is] = [entries(before), entries(next)];
  const changed = Object.keys({ ...was, ...is }).filter((k) => JSON.stringify(was[k]) !== JSON.stringify(is[k]));
  return { ...next, changedAt: { ...datesOf(before), ...Object.fromEntries(changed.map((k) => [k, next.updatedAt])) } };
}

/** This device's settings and her account's as one, or `null` when this device's stand as they are. */
export function mergeSettings(mine: Settings | null, theirs: Settings, now: string): Settings | null {
  if (!mine) return theirs;
  const [here, there] = [datesOf(mine), datesOf(theirs)];
  const later = (a: Dates, b: Dates) => Object.keys(a).filter((k) => a[k] > (b[k] ?? NEVER));
  const [onlyHere, onlyThere] = [new Set(later(here, there)), new Set(later(there, here))];
  const [recent, other] = theirs.updatedAt > mine.updatedAt ? [theirs, mine] : [mine, theirs];
  if (recent === theirs && !onlyHere.size) return theirs;
  if (recent === mine && !onlyThere.size) return null;

  /** Whose version of it to take. With one date on both it is the same change, or one from an app that does not keep dates yet. */
  const from = (k: string) => (onlyHere.has(k) ? mine : onlyThere.has(k) ? theirs : recent);
  const subjects = (area: Area) => {
    const ids = new Set([...subjectsIn(recent, area), ...subjectsIn(other, area)].map((x) => x.id));
    return [...ids].flatMap((id) => subjectsIn(from(subjectKey(area, id)), area).find((x) => x.id === id) ?? []);
  };
  return {
    ...other,
    ...recent,
    ...Object.fromEntries(fields({ ...other, ...recent }).flatMap((k) => (k in from(k) ? [[k, from(k)[k]]] : []))),
    subjects: Object.fromEntries(AREAS.map((area) => [area, subjects(area)])) as Settings['subjects'],
    changedAt: { ...there, ...here, ...Object.fromEntries([...onlyThere].map((k) => [k, there[k]])) },
    updatedAt: dateAfter(now, recent.updatedAt),
  };
}
