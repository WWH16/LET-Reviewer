import { describe, expect, it } from 'vitest';
import { batchQuizId, groupQuizzes, newQuizId, nextQuiz, quizQuestionId, searchQuestions, topicTag, upgradeQuestion } from './quiz';
import type { Question } from './types';

const old = (over: Partial<Question> & { importBatchId?: string }) => ({ id: 'x', subarea: 'english', importBatchId: 'batch-2026-11-01T08:00:00.000Z', ...over }) as Question;

describe('quiz ids', () => {
  it('turns each import batch and subject into one quiz, keeping the batch time', () => {
    expect(upgradeQuestion(old({})).quizId).toBe('quiz-2026-11-01T08:00:00.000Z~english');
    expect(upgradeQuestion(old({ subarea: 'filipino' })).quizId).toBe('quiz-2026-11-01T08:00:00.000Z~filipino');
    expect(upgradeQuestion(old({ importBatchId: 'sample' })).quizId).toBe('quiz-sample~english');
  });
  it('leaves a question that already has a quiz alone', () => {
    const q = old({ quizId: 'quiz-a' });
    expect(upgradeQuestion(q)).toBe(q);
  });
  it('sorts new quizzes by time and keeps the same stem in two quizzes apart', () => {
    expect(newQuizId('2026-11-02T00:00:00.000Z') > batchQuizId('batch-2026-11-01T00:00:00.000Z', 'english')).toBe(true);
    expect(quizQuestionId('quiz-a', 'Same  stem')).toBe(quizQuestionId('quiz-a', 'same stem'));
    expect(quizQuestionId('quiz-a', 'Same stem')).not.toBe(quizQuestionId('quiz-b', 'Same stem'));
  });
});

describe('groupQuizzes', () => {
  const qq = (quizId: string, over: Partial<Question> = {}) =>
    ({ id: Math.random().toString(36), quizId, area: 'GenEd', subarea: 'english', answer: 'A', deleted: false, updatedAt: '2026-11-03T00:00:00.000Z', ...over }) as Question;
  it('names quizzes in order within each subject and leaves out removed and unkeyed questions', () => {
    const list = groupQuizzes([
      qq('quiz-2026-11-02T00:00:00.000Z'),
      qq('quiz-2026-11-01T00:00:00.000Z'),
      qq('quiz-2026-11-01T00:00:00.000Z', { deleted: true }),
      qq('quiz-2026-11-01T00:00:00.000Z', { answer: null }),
      qq('quiz-2026-11-05T00:00:00.000Z', { subarea: 'filipino' }),
      qq('quiz-sample~english'),
      qq('quiz-gone', { deleted: true }),
    ]);
    expect(list.map((z) => `${z.subarea} ${z.name} ${z.questions.length}`)).toEqual([
      'english Quiz 1 1',
      'english Quiz 2 1',
      'english Quiz 3 1',
      'filipino Quiz 1 1',
    ]);
    expect(list[2].createdAt).toBe('2026-11-03T00:00:00.000Z');
  });
  it('adds the topic to the name, and ignores other tags', () => {
    const list = groupQuizzes([
      qq('quiz-2026-11-01T00:00:00.000Z', { tags: ['sample'] }),
      qq('quiz-2026-11-02T00:00:00.000Z', { tags: [topicTag('Subject-verb agreement')] }),
    ]);
    expect(list.map((z) => z.name)).toEqual(['Quiz 1', 'Quiz 2: Subject-verb agreement']);
  });
});

describe('past quiz takes', () => {
  it('groups answers by take, scores them, newest first, and leaves untagged answers out', async () => {
    const { pastTakes } = await import('./scoring');
    const q = (id: string) => [id, { id, quizId: 'quiz-a', answer: 'A' } as Question] as const;
    const qmap = new Map([q('1'), q('2')]);
    const a = (id: string, questionId: string, chosen: 'A' | 'B', at: string, takeId?: string) => ({ id, questionId, chosen, ms: null, mode: 'quiz' as const, at, takeId });
    const takes = pastTakes(
      [a('x', '1', 'A', '2026-11-01', 't1'), a('y', '2', 'B', '2026-11-02', 't1'), a('z', '1', 'A', '2026-11-03', 't2'), a('w', '1', 'A', '2026-11-04')],
      qmap,
    );
    expect(takes.map((t) => [t.id, t.quizId, t.correct, t.total, t.at])).toEqual([
      ['legacy-w', 'quiz-a', 1, 1, '2026-11-04'],
      ['t2', 'quiz-a', 1, 1, '2026-11-03'],
      ['t1', 'quiz-a', 1, 2, '2026-11-02'],
    ]);
  });
  it('groups answers from before take ids by run: a new quiz, a 30-minute gap or a repeated question starts a take', async () => {
    const { pastTakes } = await import('./scoring');
    const q = (id: string, quizId: string) => [id, { id, quizId, answer: 'A' } as Question] as const;
    const qmap = new Map([q('1', 'quiz-a'), q('2', 'quiz-a'), q('3', 'quiz-b')]);
    const a = (id: string, questionId: string, at: string, mode: 'quiz' | 'review' = 'quiz') => ({ id, questionId, chosen: 'A' as const, ms: null, mode, at });
    const takes = pastTakes(
      [
        a('a1', '1', '2026-11-01T08:00:00Z'),
        a('a2', '2', '2026-11-01T08:01:00Z'),
        a('a3', '1', '2026-11-01T08:02:00Z'), // repeats question 1: a retake
        a('a4', '3', '2026-11-01T08:03:00Z'), // another quiz
        a('a5', '3', '2026-11-01T09:00:00Z'), // an hour later
        a('r1', '2', '2026-11-01T08:01:30Z', 'review'),
        a('demo-x', '1', '2026-11-01T07:00:00Z'),
      ],
      qmap,
    );
    expect(takes.map((t) => [t.id, t.attempts.map((x) => x.id).join(' ')])).toEqual([
      ['legacy-a5', 'a5'],
      ['legacy-a4', 'a4'],
      ['legacy-a3', 'a3'],
      ['legacy-a1', 'a1 a2'],
    ]);
  });
  it('gives no score to a take still in progress, and one to a take with every question answered', async () => {
    const { scoredTakes } = await import('./scoring');
    const take = (id: string) => ({ id, quizId: 'quiz-a', at: '', correct: 1, total: 1, attempts: [] });
    const answered = { id: '1', chosen: 'A' as const, correct: true };
    const open = [
      { id: 'going', items: ['1', '2'], results: [answered] },
      { id: 'all-answered', items: ['1'], results: [answered] },
    ];
    expect(scoredTakes([take('ended'), take('going'), take('all-answered')], open).map((t) => t.id)).toEqual(['ended', 'all-answered']);
  });
});

describe('nextQuiz', () => {
  const quizzes = [{ id: 'old' }, { id: 'mid' }, { id: 'new' }];
  it('offers a quiz never taken before any other, the newest one first', () => {
    expect(nextQuiz(quizzes, [])).toEqual({ id: 'new' });
    expect(nextQuiz(quizzes, [{ quizId: 'new' }])).toEqual({ id: 'mid' });
  });
  it('then the quiz taken longest ago, by its latest take', () => {
    // Takes come newest first. "old" was taken first, then again last.
    expect(nextQuiz(quizzes, [{ quizId: 'old' }, { quizId: 'mid' }, { quizId: 'new' }, { quizId: 'old' }])).toEqual({ id: 'new' });
  });
  it('has nothing to offer without quizzes', () => {
    expect(nextQuiz([], [{ quizId: 'old' }])).toBeUndefined();
  });
});

describe('searchQuestions', () => {
  const sq = (id: string, over: Partial<Question> = {}) => ({ id, stem: '', choices: [], explanation: '', tags: [], deleted: false, ...over }) as Question;
  it('finds every word in any order, in the stem, choices, explanation or topic, whatever the case and accents', () => {
    const list = [
      sq('stem', { stem: 'Who wrote Noli Me Tángere?' }),
      sq('choice', { stem: 'Pick one.', choices: [{ key: 'A', text: 'José Rizal' }] }),
      sq('why', { stem: 'Which one?', explanation: 'Bloom revised the taxonomy.' }),
      sq('topic', { stem: 'Q?', tags: [topicTag('Assessment of learning')] }),
      sq('gone', { stem: 'Noli me tangere again', deleted: true }),
    ];
    const ids = (query: string) => searchQuestions(list, query).map((q) => q.id);
    expect(ids('tangere noli')).toEqual(['stem']);
    expect(ids('jose')).toEqual(['choice']);
    expect(ids('BLOOM taxonomy')).toEqual(['why']);
    expect(ids('assessment')).toEqual(['topic']);
    expect(ids('rizal bloom')).toEqual([]);
    expect(ids('  ')).toEqual([]);
  });
  it('matches a number only as a whole number, so 5 is not found in 52', () => {
    const list = [
      sq('part', { stem: 'What is 13 times 4?', choices: [{ key: 'A', text: '53' }, { key: 'B', text: '52' }] }),
      sq('whole', { stem: 'What is 3 times 5?' }),
    ];
    expect(searchQuestions(list, 'times 5').map((q) => q.id)).toEqual(['whole']);
  });
  it('lists questions with the words in that order in their stem first', () => {
    const list = [sq('apart', { stem: 'What is 5 times 4?' }), sq('in order', { stem: 'What is 4\ntimes 5?' })];
    expect(searchQuestions(list, 'Times 5').map((q) => q.id)).toEqual(['in order', 'apart']);
  });
});
