// What each stored record looks like. Checked wherever records come in from outside: a backup file, and her account. A
// damaged or hand-made one would otherwise be stored, sent to her other devices, and break each screen that reads it.

import { KEYS } from './types';

export type Check = (v: unknown) => boolean;
export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str: Check = (v) => typeof v === 'string';
/** A date the merge can compare. The rest, such as the day of her exam, is only shown. */
const date: Check = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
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
export const isQuestion = shape({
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
  updatedAt: date,
  deleted: bool,
});
export const isAttempt = shape({
  id,
  questionId: id,
  chosen: orNull(key),
  ms: orNull(num),
  mode: oneOf('quiz', 'review', 'drill', 'quick', 'qotd', 'timed', 'mock-digital', 'mock-printed'),
  at: date,
  examId: opt(str),
  takeId: opt(str),
  updatedAt: opt(date),
});
export const isMockExam = shape({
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
  updatedAt: date,
  deleted: bool,
});
// Settings take what they lack from the defaults (getSettings), so a missing field is fine; a wrong one is not.
const subjectList = list(shape({ id, name: str }));
export const isSettings = shape({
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
  changedAt: opt(dict(date)),
  updatedAt: opt(date),
});
