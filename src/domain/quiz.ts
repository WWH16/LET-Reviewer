// Quizzes: every question belongs to one, on one part and one subject. A quiz has no record of its own;
// its subject, size and date come from its questions, so it syncs and backs up with them.

import { hash } from './ids';
import type { Question } from './types';

/** A new quiz's id. The time in it sorts quizzes by when they were made. */
export const newQuizId = (now: string) => `quiz-${now}`;

/** A question's id inside its quiz, so the same question in two quizzes stays two questions. */
export const quizQuestionId = (quizId: string, stem: string) => `${quizId}~${hash(stem.toLowerCase().replace(/\s+/g, ' ').trim())}`;

/** The quiz an import batch becomes, one per subject: `batch-<time>` keeps its time, anything else its name. */
export const batchQuizId = (batchId: string, subarea: string) =>
  `quiz-${batchId.startsWith('batch-') ? batchId.slice(6) : batchId}~${subarea}`;

/**
 * Brings a question saved before quizzes up to date. Runs on the device upgrade, on old backups and on
 * rows pulled from a device that has not updated yet, so it only reads the question itself.
 */
export function upgradeQuestion(q: Question): Question {
  if (q.quizId) return q;
  const batch = (q as Question & { importBatchId?: string }).importBatchId;
  return { ...q, quizId: batchQuizId(batch ?? 'imported', q.subarea) };
}

/** A question a quiz or mock can ask: not removed, and it has an answer key. */
export const counts = (q: Question) => !q.deleted && q.answer !== null;

/** A quiz's topic rides on its questions' tags as `topic:<text>`, so it syncs and backs up with them. */
export const topicTag = (topic: string) => `topic:${topic}`;
export const topicOf = (q: Question) => q.tags?.find((t) => t.startsWith('topic:'))?.slice(6) ?? '';

export interface Quiz {
  id: string;
  area: Question['area'];
  subarea: string;
  /** "Quiz 2": its place among the subject's quizzes, oldest first, then its topic if it has one. */
  name: string;
  /** When it was made: from its id, or its oldest question for one with no time in its id. */
  createdAt: string;
  questions: Question[];
}

/** Every quiz with at least one question left, oldest first, named in order within each subject. */
export function groupQuizzes(questions: Iterable<Question>): Quiz[] {
  const byId = new Map<string, Question[]>();
  for (const q of questions) if (counts(q)) byId.set(q.quizId, [...(byId.get(q.quizId) ?? []), q]);
  const dated = [...byId].map(([id, qs]) => {
    const stamp = id.slice(5).split('~')[0];
    const createdAt = Number.isNaN(Date.parse(stamp)) ? qs.map((q) => q.updatedAt).sort()[0] : stamp;
    return { id, area: qs[0].area, subarea: qs[0].subarea, name: '', createdAt, questions: qs };
  });
  dated.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  const n = new Map<string, number>();
  for (const z of dated) {
    const k = `${z.area}/${z.subarea}`;
    n.set(k, (n.get(k) ?? 0) + 1);
    const topic = topicOf(z.questions[0]);
    z.name = topic ? `Quiz ${n.get(k)}: ${topic}` : `Quiz ${n.get(k)}`;
  }
  return dated;
}

/**
 * The quiz to offer next from a list: one never taken (the newest), else the one taken longest ago.
 * `quizzes` come oldest first and `takes` newest first, as groupQuizzes and pastTakes return them.
 */
export function nextQuiz<T extends { id: string }>(quizzes: readonly T[], takes: readonly { quizId: string }[]): T | undefined {
  const takesSince = (z: T) => {
    const i = takes.findIndex((t) => t.quizId === z.id);
    return i < 0 ? Infinity : i;
  };
  return quizzes.reduce<T | undefined>((best, z) => (!best || takesSince(z) >= takesSince(best) ? z : best), undefined);
}

/** Lowercase and without accents, so "jose" finds "José". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const isDigit = (c = '') => c >= '0' && c <= '9';

/** Whether `text` has `words`, where a number never matches part of a longer one: "5" is not in "52". */
function has(text: string, words: string): boolean {
  for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) {
    const cutBefore = isDigit(words[0]) && isDigit(text[i - 1]);
    const cutAfter = isDigit(words.at(-1)) && isDigit(text[i + words.length]);
    if (!cutBefore && !cutAfter) return true;
  }
  return false;
}

/**
 * Questions with every word of the query, in any order, in their stem, choices, explanation or topic. Those with the
 * words in the query's order in their stem come first. Removed ones stay out.
 */
export function searchQuestions(questions: Iterable<Question>, query: string): Question[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const inOrder: Question[] = [];
  const rest: Question[] = [];
  for (const q of questions) {
    if (q.deleted) continue;
    const text = fold([q.stem, ...q.choices.map((c) => c.text), q.explanation, topicOf(q)].join('\n'));
    if (!words.every((w) => has(text, w))) continue;
    (has(fold(q.stem).replace(/\s+/g, ' '), words.join(' ')) ? inOrder : rest).push(q);
  }
  return [...inOrder, ...rest];
}
