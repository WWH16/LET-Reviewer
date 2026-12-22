// What to study today: missed questions due again. Worked out from the answers alone, so it syncs and backs up
// with them.

import { addDays, dayKey } from './dates';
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
 * (the same quiz again at once) neither moves it on nor back. A new miss starts it over. A removed question never
 * comes back, though its answers still count in the scores.
 */
export function dueForReview(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>, today: string): string[] {
  const due = new Map<string, { step: number; day: string }>();
  for (const a of [...attempts].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0))) {
    const q = questions.get(a.questionId);
    if (!q || !counts(q)) continue;
    const day = dayKey(a.at);
    const r = due.get(a.questionId);
    if (!isCorrect(a, q)) due.set(a.questionId, { step: 0, day: addDays(day, GAPS[0]) });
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
