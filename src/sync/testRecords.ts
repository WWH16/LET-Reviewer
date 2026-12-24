// Whole records for the sync tests, as the app makes them.
import type { Attempt, MockExam, Question } from '../domain/types';

export const question = (id: string, updatedAt: string, over: Partial<Question> = {}): Question => ({
  id,
  quizId: 'quiz-a',
  area: 'GenEd',
  subarea: 'english',
  lang: 'en',
  stem: id,
  choices: [
    { key: 'A', text: 'one' },
    { key: 'B', text: 'two' },
  ],
  answer: 'A',
  explanation: '',
  media: null,
  tags: [],
  updatedAt,
  deleted: false,
  ...over,
});

export const attempt = (id: string, at: string, over: Partial<Attempt> = {}): Attempt => ({ id, questionId: 'q1', chosen: 'A', ms: null, mode: 'quick', at, ...over });

export const exam = (id: string, updatedAt: string, over: Partial<MockExam> = {}): MockExam => ({
  id,
  label: 'GE-1117-A',
  form: 'digital',
  part: 'GenEd',
  itemIds: ['q1'],
  timeLimitMin: null,
  paper: null,
  answers: {},
  answeredAt: {},
  flags: [],
  status: 'in-progress',
  createdAt: updatedAt,
  elapsedMs: 0,
  submittedAt: null,
  totalMin: null,
  updatedAt,
  deleted: false,
  ...over,
});
