// The sync run's view of the local database.

import { db } from '../db/db';
import { clearAllDrafts } from '../db/draft';
import { getMeta } from '../db/repo';
import { applyPulled, type Collection } from './merge';
import type { Store } from './run';
import { getState, setState } from './trigger';

export const dexieStore: Store = {
  getState,
  setState,
  restoredAt: () => getMeta<string | undefined>('restoredAt', undefined),
  // Read and written in one go, so an edit she makes meanwhile is neither missed nor written over.
  apply: (rows) =>
    db.transaction('rw', [db.questions, db.mockExams, db.attempts, db.settings], async () => {
      const ids = (collection: Collection) => rows.filter((r) => r.collection === collection).map((r) => r.id);
      const [questions, mockExams, settings, attempts] = await Promise.all([
        db.questions.bulkGet(ids('questions')),
        db.mockExams.bulkGet(ids('mockExams')),
        db.settings.get('settings'),
        db.attempts.bulkGet(ids('attempts')),
      ]);
      const taken = applyPulled(rows, {
        questions: new Map(questions.flatMap((q) => (q ? [[q.id, q.updatedAt]] : []))),
        mockExams: new Map(mockExams.flatMap((e) => (e ? [[e.id, e.updatedAt]] : []))),
        settingsUpdatedAt: settings?.updatedAt ?? null,
        attemptIds: new Set(attempts.flatMap((a) => a?.id ?? [])),
      });
      if (taken.questions.length) await db.questions.bulkPut(taken.questions);
      if (taken.mockExams.length) await db.mockExams.bulkPut(taken.mockExams);
      if (taken.attempts.length) await db.attempts.bulkPut(taken.attempts);
      if (taken.settings) await db.settings.put({ ...taken.settings, id: 'settings' });
      return taken;
    }),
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
