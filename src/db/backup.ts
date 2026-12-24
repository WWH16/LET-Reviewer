// Backup file: one versioned envelope (plan §4). Restore replaces, it does not merge.

import { db } from './db';
import { getSettings, nowIso, setMeta } from './repo';
import { clearAllDrafts } from './draft';
import { KEYS, SCHEMA_VERSION, settingsAfterErase, type Backup, type MockExam, type Question } from '../domain/types';
import { upgradeQuestion } from '../domain/quiz';
import { dateAfter, isoDay } from '../domain/dates';

export async function exportBackup(): Promise<{ filename: string; text: string }> {
  const [questions, attempts, mockExams, settings] = await Promise.all([
    db.questions.toArray(),
    db.attempts.toArray(),
    db.mockExams.toArray(),
    db.settings.get('settings'),
  ]);
  const backup: Backup = {
    type: 'backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso(),
    questions,
    attempts,
    mockExams,
    settings: settings ?? null,
  };
  // Only a note for Settings. A device too full to keep it still gets its backup, which is when she needs one most.
  await setMeta('lastBackup', { at: backup.exportedAt }).catch(() => {});
  return { filename: `let-prep-backup-${isoDay(new Date())}.json`, text: JSON.stringify(backup) };
}

// Every record is checked before anything is replaced. A damaged or hand-made file would otherwise be stored,
// synced to her other devices, and break each screen that reads it.
type Check = (v: unknown) => boolean;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str: Check = (v) => typeof v === 'string';
const id: Check = (v) => typeof v === 'string' && v.length > 0;
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const bool: Check = (v) => typeof v === 'boolean';
const oneOf = (...xs: unknown[]): Check => (v) => xs.includes(v);
const opt = (c: Check): Check => (v) => v === undefined || c(v);
const orNull = (c: Check): Check => (v) => v === null || c(v);
const list = (c: Check): Check => (v) => Array.isArray(v) && v.every(c);
const dict = (c: Check): Check => (v) => isObj(v) && Object.values(v).every(c);
const shape = (fields: Record<string, Check>): Check => (v) => isObj(v) && Object.entries(fields).every(([k, c]) => c(v[k]));

const area = oneOf('GenEd', 'ProfEd', 'Major');
const key = oneOf(...KEYS);
const isQuestion = shape({
  id,
  quizId: id,
  area,
  subarea: str,
  lang: oneOf('en', 'fil'),
  stem: str,
  choices: list(shape({ key, text: str })),
  answer: orNull(key),
  explanation: str,
  media: orNull(shape({ src: opt(str), alt: str })),
  tags: list(str),
  flagged: opt(bool),
  updatedAt: str,
  deleted: bool,
});
const isAttempt = shape({
  id,
  questionId: id,
  chosen: orNull(key),
  ms: orNull(num),
  mode: oneOf('quiz', 'review', 'drill', 'quick', 'qotd', 'timed', 'mock-digital', 'mock-printed'),
  at: str,
  examId: opt(str),
  takeId: opt(str),
});
const isMockExam = shape({
  id,
  label: str,
  form: oneOf('digital', 'printed'),
  part: area,
  itemIds: list(str),
  orders: opt(list(list(key))),
  subjects: opt(list(str)),
  timeLimitMin: orNull(num),
  paper: orNull(shape({ size: oneOf('a4', 'letter', 'folio'), columns: oneOf(1, 2), large: bool, answerKey: bool })),
  answers: dict(orNull(key)),
  answeredAt: dict(num),
  flags: list(num),
  status: oneOf('in-progress', 'printed', 'graded'),
  createdAt: str,
  elapsedMs: num,
  submittedAt: orNull(str),
  totalMin: orNull(num),
  updatedAt: str,
  deleted: bool,
});
// Settings take what they lack from the defaults (getSettings), so a missing field is fine; a wrong one is not.
const subjectList = list(shape({ id, name: str }));
const isSettings = shape({
  id: oneOf('settings'),
  name: opt(str),
  avatarBase: opt(oneOf('girl', 'boy')),
  avatarParts: opt(dict(str)),
  onboarded: opt(bool),
  level: opt(oneOf('elementary', 'secondary')),
  major: opt(str),
  subjects: opt(shape({ GenEd: subjectList, ProfEd: subjectList, Major: subjectList })),
  examDate: opt(orNull(str)),
  timer: opt(oneOf('real', '1.5', '2', 'off')),
  shortcuts: opt(bool),
  strictSheet: opt(bool),
  oneAtATime: opt(bool),
  answersAtEnd: opt(bool),
  updatedAt: opt(str),
});

/** The first damaged record, named the way the restore screen talks about it. */
function damaged(b: Backup): string | null {
  const lists: [unknown[], Check, string][] = [
    [b.questions, isQuestion, 'question'],
    [b.attempts, isAttempt, 'answer'],
    [b.mockExams, isMockExam, 'mock exam'],
  ];
  for (const [items, ok, noun] of lists) {
    const i = items.findIndex((r) => !ok(r));
    if (i >= 0) return `${noun} ${i + 1}`;
  }
  return b.settings === null || isSettings(b.settings) ? null : 'settings';
}

export interface Counts {
  questions: number;
  attempts: number;
}

export async function deviceCounts(): Promise<Counts> {
  const qs = await db.questions.toArray();
  return { questions: qs.filter((q) => !q.deleted).length, attempts: await db.attempts.count() };
}

/** Checks a parsed backup. Returns an error she can act on, or the counts for the preview. */
export function checkBackup(v: Record<string, unknown>): { ok: true; backup: Backup; counts: Counts } | { ok: false; error: string } {
  const version = Number(v.schemaVersion);
  if (!Number.isInteger(version) || version < 1 || typeof v.exportedAt !== 'string')
    return { ok: false, error: 'This file is not a backup made by this app. Nothing was restored.' };
  if (version > SCHEMA_VERSION)
    return {
      ok: false,
      error: `This backup was made by a newer version (v${version}) than this app (v${SCHEMA_VERSION}). Nothing was restored. Reload the app to update, then try again.`,
    };
  if (!Array.isArray(v.questions) || !Array.isArray(v.attempts))
    return { ok: false, error: 'This backup is missing its questions or answers. Nothing was restored.' };
  if (v.mockExams !== undefined && !Array.isArray(v.mockExams))
    return { ok: false, error: 'This backup is damaged (its mock exams). Nothing was restored.' };
  const backup = { mockExams: [], settings: null, ...v } as unknown as Backup;
  // v1 questions have no quiz yet.
  backup.questions = backup.questions.map((q) => (isObj(q) ? upgradeQuestion(q) : q));
  const bad = damaged(backup);
  if (bad) return { ok: false, error: `This backup is damaged (${bad}). Nothing was restored.` };
  const questions = backup.questions.filter((q) => !q.deleted).length;
  return { ok: true, backup, counts: { questions, attempts: backup.attempts.length } };
}

const isGraded = (r?: Question | MockExam) => !!r && 'status' in r && r.status === 'graded' && !r.deleted;
/**
 * A backup's records, dated now: in her account the newest version wins, so with their own dates the next sync would undo
 * the restore. `here` is what this device has of each. Two keep their date: one already removed in the backup, as a
 * restore removes nothing from the account, and an exam graded since, whose answers are counted there already.
 */
export const restored = <T extends Question | MockExam>(list: readonly T[], here: readonly (T | undefined)[], now: string): T[] =>
  list.map((r, i) => (r.deleted || (isGraded(here[i]) && !isGraded(r)) ? r : { ...r, updatedAt: dateAfter(now, here[i]?.updatedAt) }));

export async function restoreBackup(b: Backup) {
  clearAllDrafts();
  const now = nowIso();
  await db.transaction('rw', [db.questions, db.attempts, db.mockExams, db.settings, db.meta], async () => {
    const questions = restored(b.questions, await db.questions.bulkGet(b.questions.map((q) => q.id)), now);
    const mockExams = restored(b.mockExams, await db.mockExams.bulkGet(b.mockExams.map((e) => e.id)), now);
    const settings = b.settings && { ...b.settings, updatedAt: dateAfter(now, (await db.settings.get('settings'))?.updatedAt) };
    await Promise.all([db.questions.clear(), db.attempts.clear(), db.mockExams.clear(), db.settings.clear()]);
    await db.questions.bulkAdd(questions);
    await db.attempts.bulkAdd(b.attempts);
    await db.mockExams.bulkAdd(mockExams);
    if (settings) await db.settings.put(settings);
    // The next sync, whenever that is, starts over from the beginning (sync/run.ts).
    await setMeta('restoredAt', now);
  });
}

/**
 * Erase this device: every quiz and question, answer, mock exam and subject, the settings, and the device-only
 * notes (unfinished quizzes, last backup). Kept: who she is (name, avatar, level and major, see settingsAfterErase)
 * and her sign-in with its sync place, so she lands on an empty Study, signed in, with no welcome and nothing
 * pulled back from her account. Signing in again brings the account's copy back.
 */
export async function eraseDevice() {
  const before = await getSettings();
  clearAllDrafts();
  await db.transaction('rw', [db.questions, db.attempts, db.mockExams, db.settings, db.meta], async () => {
    await Promise.all([db.questions.clear(), db.attempts.clear(), db.mockExams.clear(), db.settings.clear(), db.meta.where('key').notEqual('sync').delete()]);
    await db.settings.put(settingsAfterErase(before));
    // The records her account did not take (sync/trigger.ts) are gone with the rest.
    await db.meta.where('key').equals('sync').modify((m) => void Object.assign(m.value as object, { refused: [] }));
  });
}
