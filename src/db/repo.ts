// Reads and writes. Screens call these instead of touching tables directly.

import { db } from './db';
import { previewImport } from '../domain/validate';
import { isCorrect } from '../domain/scoring';
import { originalKey } from '../domain/choices';
import { DEFAULT_SETTINGS, type Area, type Attempt, type Key, type MockExam, type Question, type QuizTake, type Settings } from '../domain/types';
import { dateAfter } from '../domain/dates';
import { dated } from '../domain/settings';
import { setSubjectNames } from '../domain/subjects';
import { slug } from '../domain/ids';
import sample from '../domain/sample-questions.json';
import { DEMO_PREFIX, demoAttempts } from '../domain/demo';

export const nowIso = () => new Date().toISOString();
export const uuid = () => crypto.randomUUID();

// ---------- Meta (device-only) ----------

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key);
  return row ? (row.value as T) : fallback;
}
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });

// ---------- Settings ----------

export async function getSettings(): Promise<Settings> {
  const stored = await db.settings.get('settings');
  // Settings saved before the welcome screen existed belong to someone already using the app: skip it for them.
  const s: Settings = { ...DEFAULT_SETTINGS, ...(stored && { onboarded: true }), ...stored };
  setSubjectNames(s.subjects);
  return s;
}
/** Read and written in one go, so of two changes close together neither puts the other one back. */
export async function saveSettings(patch: Partial<Settings>) {
  await db.transaction('rw', db.settings, async () => {
    const current = await getSettings();
    await db.settings.put(dated(current, { ...current, ...patch, id: 'settings', updatedAt: dateAfter(nowIso(), current.updatedAt), deleted: false }));
  });
}

// ---------- Questions ----------

/** IDs that block an import. Removed items can be imported again. */
export async function liveQuestionIds(): Promise<Set<string>> {
  const all = await db.questions.toArray();
  return new Set(all.filter((q) => !q.deleted).map((q) => q.id));
}

/** Adds new questions. One already on the device is skipped, so a fixed key is never overwritten; a removed one comes back. */
export async function importQuestions(list: Question[]): Promise<number> {
  return db.transaction('rw', db.questions, async () => {
    const existing = await db.questions.bulkGet(list.map((q) => q.id));
    const fresh = list.filter((_, i) => !existing[i] || existing[i]!.deleted);
    await db.questions.bulkPut(fresh);
    return fresh.length;
  });
}

/** The 16 sample questions, and their subjects added to hers so the sample quizzes have names. */
export async function loadSampleQuestions(): Promise<number> {
  const p = previewImport(sample, await liveQuestionIds(), { now: nowIso(), batchId: 'sample' });
  const { subjects } = await getSettings();
  const next = { ...subjects };
  for (const x of sample) {
    const area = x.area as Area;
    if (!next[area].some((s) => s.id === slug(x.subarea))) next[area] = [...next[area], { id: slug(x.subarea), name: x.subarea }];
  }
  await saveSettings({ subjects: next });
  return importQuestions(p.ready);
}

export async function saveQuestion(q: Question) {
  await db.questions.put({ ...q, updatedAt: nowIso() });
}

/** Flags or unflags a question. It syncs like any change to the question. */
export async function flagQuestion(id: string, flagged: boolean) {
  await db.questions.update(id, { flagged, updatedAt: nowIso() });
}

export async function removeQuestion(id: string) {
  await db.questions.update(id, { deleted: true, updatedAt: nowIso() });
}

/** Removes a whole quiz. Past answers stay, so history and Stats keep them. Returns the ids, for Undo. */
export async function removeQuiz(quizId: string): Promise<string[]> {
  const now = nowIso();
  const ids = (await db.questions.where('quizId').equals(quizId).toArray()).filter((q) => !q.deleted).map((q) => q.id);
  await db.questions.where('id').anyOf(ids).modify((q) => {
    q.deleted = true;
    q.updatedAt = now;
  });
  return ids;
}

/** Brings soft-deleted questions back (the Undo on a remove). */
export async function restoreQuestions(ids: string[]) {
  const now = nowIso();
  await db.questions.where('id').anyOf(ids).modify((q) => {
    q.deleted = false;
    q.updatedAt = now;
  });
}


// ---------- Quiz takes (device-only, so a quiz left midway can be continued) ----------

const TAKES = 'quizTakes';
export const getTakes = () => getMeta<QuizTake[]>(TAKES, []);

/** Saves a take, newest first. Read and written in one go, so a save close behind another never puts the older one back. */
export async function saveTake(t: QuizTake) {
  await db.transaction('rw', db.meta, async () => {
    const rest = (await getTakes()).filter((x) => x.id !== t.id);
    await setMeta(TAKES, [{ ...t, updatedAt: nowIso() }, ...rest]);
  });
}

export async function dropTake(id: string) {
  await setMeta(TAKES, (await getTakes()).filter((x) => x.id !== id));
}

/**
 * Discards a take left midway. Its answers still count for their subject, but as practice, as a review's do, so no past
 * take lists them. Returns what puts it back.
 */
export async function discardTake(t: QuizTake): Promise<() => Promise<void>> {
  const ids = await db.attempts.filter((a) => a.takeId === t.id).primaryKeys();
  // The take and its answers change together, or not at all.
  const move = (take: () => Promise<void>, answers: Pick<Attempt, 'mode' | 'takeId'>) =>
    db.transaction('rw', db.meta, db.attempts, async () => {
      await take();
      const now = nowIso();
      await db.attempts.where('id').anyOf(ids).modify((a) => void Object.assign(a, answers, { updatedAt: dateAfter(now, a.updatedAt ?? a.at) }));
    });
  await move(() => dropTake(t.id), { mode: 'review', takeId: undefined });
  return () => move(() => saveTake(t), { mode: 'quiz', takeId: t.id });
}

// ---------- Attempts ----------

/** Saves one answer and, in a quiz, the take as it now stands: both or neither, so trying again never counts it twice. */
export async function recordAttempt(a: Omit<Attempt, 'id' | 'at'>, take?: QuizTake) {
  await db.transaction('rw', db.attempts, db.meta, async () => {
    await db.attempts.add({ ...a, id: uuid(), at: nowIso() });
    if (take) await saveTake(take);
  });
}

// ---------- Mock exams ----------

export async function saveExam(e: MockExam) {
  await db.mockExams.put({ ...e, updatedAt: nowIso() });
}

export async function updateExam(id: string, patch: Partial<MockExam>) {
  await db.mockExams.update(id, { ...patch, updatedAt: nowIso() });
}

/** Saves one answer at once, so a dead battery loses nothing (plan §8.2). `undefined` clears it. */
export async function answerExam(id: string, n: number, key: Key | null | undefined, elapsedMs?: number) {
  await db.mockExams
    .where('id')
    .equals(id)
    .modify((e) => {
      if (key === undefined) delete e.answers[String(n)];
      else e.answers[String(n)] = key;
      if (elapsedMs !== undefined) e.answeredAt[String(n)] = elapsedMs;
      e.updatedAt = nowIso();
    });
}

export async function toggleExamFlag(id: string, n: number) {
  await db.mockExams
    .where('id')
    .equals(id)
    .modify((e) => {
      e.flags = e.flags.includes(n) ? e.flags.filter((x) => x !== n) : [...e.flags, n].sort((a, b) => a - b);
      e.updatedAt = nowIso();
    });
}

/** Writes one attempt per item and marks the exam graded (plan §8.5). */
export async function gradeExam(exam: MockExam): Promise<{ correct: number; total: number }> {
  const qs = await db.questions.bulkGet(exam.itemIds);
  const at = nowIso();
  const mode = exam.form === 'digital' ? 'mock-digital' : 'mock-printed';
  const attempts: Attempt[] = exam.itemIds.map((questionId, i) => {
    // The exam saves the letters she saw; the answer is kept as the question's own key.
    const letter = exam.answers[String(i + 1)] ?? null;
    return { id: uuid(), questionId, chosen: letter && originalKey(exam.orders?.[i], letter), ms: null, mode, at, examId: exam.id };
  });
  const correct = attempts.filter((a, i) => isCorrect(a, qs[i])).length;
  await db.transaction('rw', db.attempts, db.mockExams, async () => {
    // Grading is idempotent: a second Submit or Grade (a double tap, a time-up racing a tap) adds nothing.
    if ((await db.mockExams.get(exam.id))?.status === 'graded') return;
    await db.attempts.bulkAdd(attempts);
    await db.mockExams.update(exam.id, { status: 'graded', submittedAt: at, updatedAt: at });
  });
  return { correct, total: attempts.length };
}

// ---------- Device storage ----------

/** Asks the browser not to evict this site's data (DX R10). */
export async function protectStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  const already = await navigator.storage.persisted();
  return already || navigator.storage.persist();
}

// ---------- Sample answers ----------

/** Fills the app with six weeks of sample answers (and the sample questions, if the bank is empty). */
export async function loadDemoData(): Promise<number> {
  if (!(await liveQuestionIds()).size) await loadSampleQuestions();
  const list = demoAttempts(await db.questions.toArray(), new Date());
  await db.transaction('rw', db.attempts, async () => {
    await db.attempts.where('id').startsWith(DEMO_PREFIX).delete();
    await db.attempts.bulkAdd(list);
  });
  return list.length;
}

/** Removes the sample answers only. Real answers stay. */
export const clearDemoData = () => db.attempts.where('id').startsWith(DEMO_PREFIX).delete();
