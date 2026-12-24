import { describe, expect, it } from 'vitest';
import { checkBackup, restored } from './backup';
import { DEFAULT_SETTINGS, SCHEMA_VERSION, type MockExam, type Question } from '../domain/types';
import { newExam } from '../features/mock/newExam';

const question = (id: string, deleted = false) => ({
  id,
  quizId: 'quiz-a',
  area: 'GenEd',
  subarea: 'english',
  lang: 'en',
  stem: 'Pick one.',
  choices: [
    { key: 'A', text: 'one' },
    { key: 'B', text: 'two' },
  ],
  answer: 'A',
  explanation: '',
  media: null,
  tags: [],
  updatedAt: '2026-11-08T00:00:00Z',
  deleted,
});
const attempt = (id: string) => ({ id, questionId: 'q1', chosen: 'A', ms: 900, mode: 'quiz', at: '2026-11-08T00:00:00Z' });

describe('checkBackup', () => {
  const ok = {
    type: 'backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: '2026-11-08T00:00:00Z',
    questions: [question('q1'), question('q2', true)],
    attempts: [attempt('a1'), attempt('a2'), attempt('a3')],
  };

  it('counts live questions and answers for the preview', () => {
    expect(checkBackup(ok)).toMatchObject({ ok: true, counts: { questions: 1, attempts: 3 } });
  });
  it('refuses a backup from a newer version and changes nothing', () => {
    const r = checkBackup({ ...ok, schemaVersion: SCHEMA_VERSION + 1 });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/newer version .* Nothing was restored/);
  });
  it('gives v1 questions their quiz', () => {
    const { quizId: _, ...v1 } = question('a');
    const r = checkBackup({ ...ok, schemaVersion: 1, questions: [{ ...v1, importBatchId: 'sample' }] });
    expect(r.ok && r.backup.questions[0].quizId).toBe('quiz-sample~english');
  });
  it('refuses a file with no version', () => {
    expect(checkBackup({ questions: [], attempts: [] }).ok).toBe(false);
  });
  it('names the first damaged record and restores nothing', () => {
    const { choices: _, ...noChoices } = question('q3');
    const cases: [Record<string, unknown>, string][] = [
      [{ questions: [question('q1'), noChoices] }, 'question 2'],
      [{ questions: [{ ...question('q1'), area: 'Art' }] }, 'question 1'],
      [{ attempts: [attempt('a1'), { ...attempt('a2'), chosen: 'E' }] }, 'answer 2'],
      [{ mockExams: [{ id: 'm1' }] }, 'mock exam 1'],
      [{ settings: { id: 'settings', timer: 90 } }, 'settings'],
      [{ settings: { id: 'settings', answersAtEnd: 'yes' } }, 'settings'],
    ];
    for (const [patch, name] of cases) {
      const r = checkBackup({ ...ok, ...patch });
      expect(!r.ok && r.error).toBe(`This backup is damaged (${name}). Nothing was restored.`);
    }
  });
  it('takes mock exams as the app makes them, digital and printed', () => {
    const q = question('q1') as Question;
    const make = (form: 'digital' | 'printed') =>
      newExam({
        part: 'GenEd',
        form,
        itemIds: ['q1'],
        qmap: new Map([['q1', q]]),
        subjects: ['english'],
        paper: form === 'printed' ? { size: 'a4', columns: 2, large: false, answerKey: true } : null,
        settings: DEFAULT_SETTINGS,
        labels: [],
        timeLimitMin: 20,
      });
    const taken = { ...make('digital'), answers: { '1': 'B' as const }, answeredAt: { '1': 4000 }, flags: [1] };
    expect(checkBackup({ ...ok, mockExams: [taken, make('printed')], settings: DEFAULT_SETTINGS }).ok).toBe(true);
  });
  it('takes settings with fields missing, as older versions saved them', () => {
    expect(checkBackup({ ...ok, settings: { id: 'settings', name: 'Ana' } }).ok).toBe(true);
  });
});

// In her account the newest version of a record wins, and a removal is a version too.
describe('restored', () => {
  const now = '2026-12-24T08:00:00.000Z';
  const q = (over: Partial<Question> = {}) => ({ ...question('q1'), ...over }) as Question;
  const exam = (over: Partial<MockExam>) => ({ id: 'e1', status: 'printed', updatedAt: '2026-11-08T00:00:00Z', deleted: false, ...over }) as MockExam;

  it('dates a record now, later than its removal', () => {
    expect(restored([q()], [q({ deleted: true, updatedAt: '2026-12-23T00:00:00Z' })], now)).toEqual([q({ updatedAt: now })]);
    expect(restored([q()], [undefined], now)).toEqual([q({ updatedAt: now })]);
  });
  it('dates it after the version on this device when the clock is behind that', () => {
    const [r] = restored([q()], [q({ deleted: true, updatedAt: '2026-12-25T00:00:00.000Z' })], now);
    expect(r).toMatchObject({ deleted: false, updatedAt: '2026-12-25T00:00:00.001Z' });
  });
  it('never removes: what was removed in the backup keeps its date', () => {
    const gone = q({ deleted: true });
    expect(restored([gone], [q({ updatedAt: '2026-12-23T00:00:00Z' })], now)).toEqual([gone]);
  });
  it('leaves an exam graded since as it was in the backup, so the graded one in the account wins', () => {
    expect(restored([exam({})], [exam({ status: 'graded' })], now)).toEqual([exam({})]);
    expect(restored([exam({})], [exam({ status: 'graded', deleted: true })], now)[0].updatedAt).toBe(now);
    expect(restored([exam({ status: 'graded' })], [exam({ status: 'graded' })], now)[0].updatedAt).toBe(now);
  });
});
