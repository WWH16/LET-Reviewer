// What sync does with records, with no network and no database: which pulled rows the device takes,
// and which local records go up. The newest `updatedAt` wins, for settings one by one; answers are only ever added.

import { DEMO_PREFIX } from '../domain/demo';
import { upgradeQuestion } from '../domain/quiz';
import { isAttempt, isMockExam, isObj, isQuestion, isSettings } from '../domain/records';
import { mergeSettings } from '../domain/settings';
import type { Attempt, MockExam, Question, Settings } from '../domain/types';

export type Collection = 'questions' | 'attempts' | 'mockExams' | 'settings';

/** A row as pulled. `updated_at` is the server's clock; the record's own `updatedAt` is a device's. */
export interface Row {
  collection: Collection;
  id: string;
  data: unknown;
  deleted: boolean;
  updated_at: string;
}
/** A row to push: the server fills in the owner and `updated_at`. */
export type PushRow = Omit<Row, 'updated_at'>;

export interface Records {
  questions: Question[];
  mockExams: MockExam[];
  settings: Settings | null;
  attempts: Attempt[];
}

/** What the device holds of the pulled records, as far as merging needs: `updatedAt` by id, which answers exist, and her settings. */
export interface LocalIndex {
  questions: Map<string, string>;
  mockExams: Map<string, string>;
  settings: Settings | null;
  attemptIds: Set<string>;
}

/** What the device takes of the pulled rows. */
export interface Applied extends Records {
  /** The rows this version of the app cannot read: damaged, or written by a newer one. They stay in the account. */
  skipped: string[];
}

const CHECKS = { questions: isQuestion, attempts: isAttempt, mockExams: isMockExam, settings: isSettings };
/** The record in a row, or `null` for one this version cannot read. A question from a device that has not updated yet comes without its quiz. */
function recordIn({ collection, id, data }: Row): unknown {
  if (!isObj(data) || data.id !== id) return null;
  const record = collection === 'questions' ? upgradeQuestion(data as unknown as Question) : data;
  return CHECKS[collection]?.(record) ? record : null; // no check: a collection only a newer version knows
}

/** The pulled records the device should write. ISO timestamps compare correctly as strings. */
export function applyPulled(rows: readonly Row[], local: LocalIndex, now = new Date().toISOString()): Applied {
  const questions = new Map<string, Question>();
  const mockExams = new Map<string, MockExam>();
  const attempts = new Map<string, Attempt>();
  const skipped: string[] = [];
  let settings: Settings | null = null;
  // A later row for the same record in this batch is compared with the earlier one, not only with the device.
  const seen = { questions: new Map(local.questions), mockExams: new Map(local.mockExams), settings: local.settings };
  const newer = (mine: string | null | undefined, theirs: string | undefined) => !!theirs && (!mine || theirs > mine);

  for (const row of rows) {
    const data = recordIn(row);
    if (!data) {
      skipped.push(nameOf(row));
    } else if (row.collection === 'attempts') {
      if (!local.attemptIds.has(row.id)) attempts.set(row.id, data as Attempt);
    } else if (row.collection === 'settings') {
      const merged = mergeSettings(seen.settings, data as Settings, now);
      if (merged) settings = seen.settings = merged;
    } else if (newer(seen[row.collection].get(row.id), (data as Question | MockExam).updatedAt)) {
      seen[row.collection].set(row.id, (data as Question | MockExam).updatedAt);
      if (row.collection === 'questions') questions.set(row.id, data as Question);
      else mockExams.set(row.id, data as MockExam);
    }
  }
  return { questions: [...questions.values()], mockExams: [...mockExams.values()], settings, attempts: [...attempts.values()], skipped };
}

/**
 * The server refuses a row over 64 KB (supabase/migrations/20261210000000_limits.sql), so such a record stays on this
 * device. The app's largest, a 150-item mock exam, is about 15 KB. Measured as JSON text, with room left for the server
 * counting a little differently.
 */
export const MAX_ROW_CHARS = 48_000;
export const fits = (r: PushRow) => JSON.stringify(r.data).length <= MAX_ROW_CHARS;

/** What the server's JSON cannot hold, and pasted text can: a NUL, and half of an emoji cut in two. */
const UNSTORABLE = /[\0\p{Surrogate}]/gu;
const storable = <T>(record: T): T => JSON.parse(JSON.stringify(record, (_key, v: unknown) => (typeof v === 'string' ? v.replace(UNSTORABLE, '') : v)));

/** A record's name across the four tables. */
export const nameOf = (r: Pick<Row, 'collection' | 'id'>) => `${r.collection}/${r.id}`;
/** One version of a record, told apart from an edited one. */
export const versionOf = (r: PushRow) => {
  const { updatedAt, at } = (r.data ?? {}) as { updatedAt?: string; at?: string };
  return `${nameOf(r)} ${updatedAt ?? at}`;
};

/** Local records changed after `since`, as rows. Sample answers stay on the device. */
export function toPush(all: Records, since: string): PushRow[] {
  const changed = <T extends { id: string; updatedAt: string; deleted: boolean }>(collection: Collection, list: readonly T[]): PushRow[] =>
    list.filter((r) => r.updatedAt > since).map((r) => ({ collection, id: r.id, data: storable(r), deleted: r.deleted }));
  return [
    ...changed('questions', all.questions),
    ...changed('mockExams', all.mockExams),
    ...(all.settings ? changed('settings', [all.settings]) : []),
    ...all.attempts
      .filter((a) => a.at > since && !a.id.startsWith(DEMO_PREFIX))
      .map((a): PushRow => ({ collection: 'attempts', id: a.id, data: storable(a), deleted: false })),
  ];
}
