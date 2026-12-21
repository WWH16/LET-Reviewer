import { describe, expect, it } from 'vitest';
import { dueForReview, newToday } from './study';
import type { Attempt, Question } from './types';

const q = (id: string, over: Partial<Question> = {}): Question => ({
  id,
  quizId: 'quiz-1',
  area: 'ProfEd',
  subarea: 'assessment',
  lang: 'en',
  stem: `${id}?`,
  choices: [
    { key: 'A', text: 'a' },
    { key: 'B', text: 'b' },
  ],
  answer: 'B',
  explanation: '',
  media: null,
  tags: [],
  updatedAt: '2026-11-01T00:00:00.000Z',
  deleted: false,
  ...over,
});
/** An answer at local time `at`: right picks B, wrong picks A. */
const att = (questionId: string, at: string, right: boolean): Attempt => ({ id: `${questionId}@${at}`, questionId, chosen: right ? 'B' : 'A', ms: 1, mode: 'quiz', at });

describe('dueForReview', () => {
  it('brings a missed question back after 1, 3 and 7 days, most overdue first', () => {
    const qs = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => q(id));
    const qmap = new Map([...qs, q('g', { deleted: true })].map((x) => [x.id, x]));
    const attempts = [
      att('a', '2026-12-20T12:00', false), // missed yesterday: due today
      att('b', '2026-12-21T12:00', false), // missed today: due tomorrow
      att('c', '2026-12-01T12:00', false), // right on its day, so back 3 days later, Dec 5
      att('c', '2026-12-02T12:00', true),
      att('d', '2026-12-01T12:00', false), // right on its day three times: done
      att('d', '2026-12-02T12:00', true),
      att('d', '2026-12-05T12:00', true),
      att('d', '2026-12-12T12:00', true),
      att('e', '2026-12-18T12:00', false), // right again at once, before its day: still due Dec 19
      att('e', '2026-12-18T12:05', true),
      att('f', '2026-12-10T12:00', true), // never missed
      att('g', '2026-12-01T12:00', false), // removed
    ];
    expect(dueForReview(attempts, qmap, '2026-12-21')).toEqual(['c', 'e', 'a']);
  });
});

describe('newToday', () => {
  it('shares the questions not answered yet over the days left, counting the ones first answered today', () => {
    const qs = Array.from({ length: 10 }, (_, i) => q(`n${i}`));
    const keep = (x: Question) => x.area !== 'Major';
    const attempts = [
      att('n0', '2026-12-01T12:00', true), // answered before today
      att('n1', '2026-12-02T12:00', false),
      att('n2', '2026-12-20T12:00', true),
      { ...att('n5', '2026-12-10T12:00', false), chosen: null }, // left blank in a mock: not answered yet
      att('n3', '2026-12-21T09:00', true), // first answered today
      att('n4', '2026-12-21T10:00', false),
      att('n0', '2026-12-21T11:00', true), // answered before, again today: not new
    ];
    // 7 not answered before today, over 5 days: 2 a day.
    expect(newToday(attempts, [...qs, q('m', { area: 'Major' })], keep, '2026-12-21', '2026-12-26')).toEqual({ target: 2, done: 2 });
    expect(newToday(attempts, qs, keep, '2026-12-21', null)).toBeNull();
    expect(newToday(attempts, qs, keep, '2026-12-21', '2026-12-21')).toBeNull();
  });
});
