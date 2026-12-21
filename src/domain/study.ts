// What to study today: missed questions due again, and new questions to answer before the exam. Both are worked out
// from the answers alone, so they sync and back up with them.

import { addDays, dayKey, daysBetween } from './dates';
import { counts } from './quiz';
import { isCorrect } from './scoring';
import type { Attempt, Question } from './types';

/** Days until a missed question comes back: after the miss, then after each right answer given on or after its day. */
const GAPS = [1, 3, 7];

/** How many due questions one review asks. */
export const REVIEW_SIZE = 20;

/**
 * Questions due for review by `today`, most overdue first. A miss brings a question back the next day; each right
 * answer on or after its day sends it 3, then 7 days on, and the third takes it out. A right answer before its day
 * (the same quiz again at once) neither moves it on nor back. A new miss starts it over.
 */
export function dueForReview(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>, today: string): string[] {
  const due = new Map<string, { step: number; day: string }>();
  for (const a of [...attempts].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0))) {
    const ok = isCorrect(a, questions.get(a.questionId));
    if (ok === null) continue;
    const day = dayKey(a.at);
    const r = due.get(a.questionId);
    if (!ok) due.set(a.questionId, { step: 0, day: addDays(day, GAPS[0]) });
    else if (r && day >= r.day) {
      if (r.step + 1 < GAPS.length) due.set(a.questionId, { step: r.step + 1, day: addDays(day, GAPS[r.step + 1]) });
      else due.delete(a.questionId);
    }
  }
  return [...due]
    .filter(([, r]) => r.day <= today)
    .sort(([, x], [, y]) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0))
    .map(([id]) => id);
}

/**
 * Today's share of the questions not answered yet, so each is answered once before the exam, and how many were first
 * answered today. `keep` picks her parts. Null with no exam date, and from the exam day on.
 */
export function newToday(
  attempts: readonly Attempt[],
  questions: Iterable<Question>,
  keep: (q: Question) => boolean,
  today: string,
  examDate: string | null,
): { target: number; done: number } | null {
  const left = examDate ? daysBetween(today, examDate) : 0;
  if (left <= 0) return null;
  // The day each question was first answered. A mock item left blank was not answered.
  const first = new Map<string, string>();
  for (const a of attempts) {
    if (a.chosen === null) continue;
    const day = dayKey(a.at);
    const prev = first.get(a.questionId);
    if (prev === undefined || day < prev) first.set(a.questionId, day);
  }
  let open = 0;
  let done = 0;
  for (const q of questions) {
    if (!counts(q) || !keep(q)) continue;
    const day = first.get(q.id);
    if (day === undefined || day === today) open++;
    if (day === today) done++;
  }
  return { target: Math.ceil(open / left), done };
}
