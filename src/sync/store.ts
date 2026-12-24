// The sync run's view of the local database.

import { db } from '../db/db';
import { clearAllDrafts } from '../db/draft';
import { getMeta } from '../db/repo';
import type { Settings } from '../domain/types';
import { upgradeQuestion } from '../domain/quiz';
import type { Collection } from './merge';
import type { Store } from './run';
import { getState, setState } from './trigger';

export const dexieStore: Store = {
  getState,
  setState,
  restoredAt: () => getMeta<string | undefined>('restoredAt', undefined),
  index: async (rows) => {
    const ids = (collection: Collection) => rows.filter((r) => r.collection === collection).map((r) => r.id);
    const [questions, mockExams, settings, attempts] = await Promise.all([
      db.questions.bulkGet(ids('questions')),
      db.mockExams.bulkGet(ids('mockExams')),
      db.settings.get('settings'),
      db.attempts.bulkGet(ids('attempts')),
    ]);
    return {
      questions: new Map(questions.flatMap((q) => (q ? [[q.id, q.updatedAt]] : []))),
      mockExams: new Map(mockExams.flatMap((e) => (e ? [[e.id, e.updatedAt]] : []))),
      settingsUpdatedAt: settings?.updatedAt ?? null,
      attemptIds: new Set(attempts.flatMap((a) => a?.id ?? [])),
    };
  },
  write: async (r) => {
    if (!r.questions.length && !r.mockExams.length && !r.attempts.length && !r.settings) return;
    await db.transaction('rw', [db.questions, db.mockExams, db.attempts, db.settings], async () => {
      // A question from a device that has not updated yet arrives without its quiz.
      await db.questions.bulkPut(r.questions.map(upgradeQuestion));
      await db.mockExams.bulkPut(r.mockExams);
      await db.attempts.bulkPut(r.attempts);
      if (r.settings) await db.settings.put({ ...r.settings, id: 'settings' } as Settings);
    });
  },
  changed: async (since) => {
    const [questions, mockExams, settings, attempts] = await Promise.all([
      db.questions.where('updatedAt').above(since).toArray(),
      db.mockExams.where('updatedAt').above(since).toArray(),
      db.settings.get('settings'),
      db.attempts.where('at').above(since).toArray(),
    ]);
    return { questions, mockExams, settings: settings ?? null, attempts };
  },
  clear: async () => {
    clearAllDrafts();
    await db.transaction('rw', [db.questions, db.mockExams, db.attempts, db.settings], () =>
      Promise.all([db.questions.clear(), db.mockExams.clear(), db.attempts.clear(), db.settings.clear()]),
    );
  },
};
