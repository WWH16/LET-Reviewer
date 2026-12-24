// Live queries: a screen using these re-renders whenever the data changes.
// Each returns `undefined` while the first read is in flight.

import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { getMeta, getSettings } from './repo';
import type { MockExam, Question, QuizTake } from '../domain/types';
import { DEMO_PREFIX } from '../domain/demo';
import { shown } from '../domain/choices';

/** All questions by id, including removed ones, so old attempts still resolve. */
export const useQuestionMap = () =>
  useLiveQuery(async () => new Map((await db.questions.toArray()).map((q): [string, Question] => [q.id, q])));

/**
 * One exam's questions by id, as the exam shows them, read by key instead of loading the whole bank.
 * `undefined` while loading, `null` when there is no exam.
 */
export const useExamQuestions = (exam: MockExam | null | undefined) =>
  useLiveQuery(async () => {
    if (!exam) return null;
    const qs = await db.questions.bulkGet(exam.itemIds);
    // As shown in this exam: its own choice order, so answers are in the letters she saw.
    return new Map(qs.flatMap((q, i): [string, Question][] => (q ? [[q.id, shown(q, exam.orders?.[i])]] : [])));
  }, [exam?.id]);

/**
 * Oldest first, so nothing downstream has to sort. Sorted here and not read off the `at` index: for an index, Dexie
 * notes the key of every row it read, which took longer than the sort does.
 */
export const useAttempts = () =>
  useLiveQuery(async () => [...(await db.attempts.toArray())].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)));

export const useSettings = () => useLiveQuery(getSettings);

export const useExams = () =>
  useLiveQuery(async () => (await db.mockExams.orderBy('createdAt').reverse().toArray()).filter((e) => !e.deleted));

/** `null` when this device has no such exam, so a screen can say so instead of loading for ever. */
export const useExam = (id: string | undefined) => useLiveQuery(async () => (id && (await db.mockExams.get(id))) || null, [id]);

export const useMeta = <T>(key: string, fallback: T) => useLiveQuery(() => getMeta(key, fallback), [key]);

/**
 * When she last changed a question, a mock exam or a setting, or discarded a quiz, which changes its answers. Left out:
 * her answers, one by one. A quiz's go up when it ends, and those of an exam she is taking when she submits it.
 */
export const useLastChange = () =>
  useLiveQuery(async () => {
    const changed = await Promise.all([
      db.questions.orderBy('updatedAt').last(),
      db.attempts.orderBy('updatedAt').last(),
      db.mockExams.orderBy('updatedAt').reverse().filter((e) => e.deleted || e.status !== 'in-progress').first(),
      db.settings.get('settings'),
    ]);
    return changed.map((r) => r?.updatedAt ?? '').sort().at(-1);
  });

/** How many sample answers (Settings, Sample data) are on this device. */
export const useDemoCount = () => useLiveQuery(() => db.attempts.where('id').startsWith(DEMO_PREFIX).count());

/** The last backup file and how many answers came after it. One read: in two, the count of every answer shows first. */
export const useLastBackup = () =>
  useLiveQuery(async () => {
    const last = await getMeta<{ at: string } | null>('lastBackup', null);
    return last && { at: last.at, since: await db.attempts.where('at').above(last.at).count() };
  });

/** What Unfinished lists: quiz takes whose quiz is still there, and mock exams not graded yet. */
export const useUnfinishedCount = () =>
  useLiveQuery(async () => {
    const takes = await getMeta<QuizTake[]>('quizTakes', []);
    const quizzes = new Set((await db.questions.toArray()).filter((q) => !q.deleted).map((q) => q.quizId));
    const mocks = await db.mockExams.filter((e) => !e.deleted && e.status !== 'graded').count();
    return takes.filter((t) => t.results.length && quizzes.has(t.quizId)).length + mocks;
  });
