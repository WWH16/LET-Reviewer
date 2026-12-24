// What sync does with records, with no network and no database: which pulled rows the device takes,
// and which local records go up. The newest version of a record wins, and of settings the newest of each.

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

/** What the device holds of the pulled records, as far as merging needs: the date of each by id, and her settings. */
export interface LocalIndex {
  questions: Map<string, string>;
  mockExams: Map<string, string>;
  attempts: Map<string, string>;
  settings: Settings | null;
}

/** The date of this version of a record. An answer has one of its own only once its quiz is discarded. */
export const dateOf = (r: { updatedAt?: string; at?: string }): string => r.updatedAt ?? r.at ?? '';

/** What the device takes of the pulled rows. */
export interface Applied extends Records {
  /** The rows this version of the app cannot read: damaged, or written by a newer one. They stay in the account. */
  skipped: string[];
}

const CHECKS = { questions: isQuestion, attempts: isAttempt, mockExams: isMockExam, settings: isSettings };
/** The record in a row, or `null` for one this version cannot read. A question from a device that has not updated yet comes without its quiz. */
function recordIn({ collection, id, data }: Row): object | null {
  if (!isObj(data) || data.id !== id) return null;
  const record = collection === 'questions' ? upgradeQuestion(data as unknown as Question) : data;
  return CHECKS[collection]?.(record) ? (record as object) : null; // no check: a collection only a newer version knows
}

/** The pulled records the device should write. ISO timestamps compare correctly as strings. */
export function applyPulled(rows: readonly Row[], local: LocalIndex, now = new Date().toISOString()): Applied {
  const taken = { questions: new Map<string, Question>(), mockExams: new Map<string, MockExam>(), attempts: new Map<string, Attempt>() };
  const skipped: string[] = [];
  let settings: Settings | null = null;
  // A later row for the same record in this batch is compared with the earlier one, not only with the device.
  const seen = { questions: new Map(local.questions), mockExams: new Map(local.mockExams), attempts: new Map(local.attempts), settings: local.settings };

  for (const row of rows) {
    const record = recordIn(row);
    if (!record) {
      skipped.push(nameOf(row));
    } else if (row.collection === 'settings') {
      const merged = mergeSettings(seen.settings, record as Settings, now);
      if (merged) settings = seen.settings = merged;
    } else if (dateOf(record) > (seen[row.collection].get(row.id) ?? '')) {
      seen[row.collection].set(row.id, dateOf(record));
      (taken[row.collection] as Map<string, unknown>).set(row.id, record);
    }
  }
  return { questions: [...taken.questions.values()], mockExams: [...taken.mockExams.values()], attempts: [...taken.attempts.values()], settings, skipped };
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
export const versionOf = (r: PushRow) => `${nameOf(r)} ${dateOf(r.data ?? {})}`;

/** Local records changed after `since`, as rows. Sample answers stay on the device. */
export function toPush(all: Records, since: string): PushRow[] {
  const changed = (collection: Collection, list: readonly { id: string; updatedAt?: string; at?: string; deleted?: boolean }[]): PushRow[] =>
    list.filter((r) => dateOf(r) > since).map((r) => ({ collection, id: r.id, data: storable(r), deleted: !!r.deleted }));
  return [
    ...changed('questions', all.questions),
    ...changed('mockExams', all.mockExams),
    ...changed('settings', all.settings ? [all.settings] : []),
    ...changed('attempts', all.attempts.filter((a) => !a.id.startsWith(DEMO_PREFIX))),
  ];
}
