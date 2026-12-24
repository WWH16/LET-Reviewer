// Local database (IndexedDB through Dexie). The source of truth: every screen reads and writes here.
// To change the schema, add a new `db.version(n)` below with an `.upgrade()`, and bump
// SCHEMA_VERSION in domain/types.ts so backups record which shape they hold.

import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Attempt, MockExam, Question, Settings } from '../domain/types';
import { dateAfter } from '../domain/dates';
import { upgradeQuestion } from '../domain/quiz';

/** Device-only values (never synced): last backup, drill presets, storage status. */
export interface MetaRow {
  key: string;
  value: unknown;
}

// Screens that read the same rows share them, frozen, in place of a copy each: with thousands of answers, the copies made
// every screen slow to open. So never change a row a live query gave you.
export const db = new Dexie('let-reviewer', { cache: 'immutable' }) as Dexie & {
  questions: EntityTable<Question, 'id'>;
  attempts: EntityTable<Attempt, 'id'>;
  mockExams: EntityTable<MockExam, 'id'>;
  settings: EntityTable<Settings, 'id'>;
  meta: EntityTable<MetaRow, 'key'>;
};

db.version(1).stores({
  questions: 'id, area, subarea, status, source, importBatchId, updatedAt',
  attempts: 'id, questionId, at, mode, examId',
  mockExams: 'id, status, createdAt, updatedAt',
  settings: 'id',
  meta: 'key',
});

// Quizzes: each question gets the quiz its import batch becomes.
db.version(2)
  .stores({ questions: 'id, quizId, area, subarea, status, source, importBatchId, updatedAt' })
  .upgrade((tx) => tx.table<Question>('questions').toCollection().modify((q) => void (q.quizId = upgradeQuestion(q).quizId)));

// The bank's status, source and import-batch filters are gone.
db.version(3).stores({ questions: 'id, quizId, area, subarea, updatedAt' });

// An answer changes when its quiz is discarded, and sync looks for what changed.
db.version(4).stores({ attempts: 'id, questionId, at, mode, examId, updatedAt' });

// Of two versions of a record the newest wins, in her account and on her other devices. So a change is dated after the
// version it was made on, also when this device's clock is behind: or the change would be dropped without a word.
// Settings do the same in repo.saveSettings, where each setting takes that date.
for (const table of [db.questions, db.mockExams] as Table<{ updatedAt: string }>[]) {
  table.hook('updating', ({ updatedAt }: { updatedAt?: string }, _id, old) =>
    updatedAt ? { updatedAt: dateAfter(updatedAt, old.updatedAt) } : undefined,
  );
}
