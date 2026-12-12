// Shuffled choices: each quiz take and each mock shows the choices in a new order, so the answer is not
// always the same letter. She sees the letters A to D in that order; answers are saved as the original
// keys, so history and Stats never depend on how a question was shown.

import { shuffle } from './examDraw';
import { KEYS, type Key, type Question } from './types';

/** A choice that names other choices ("all of the above", "both A and B") stops making sense once moved. */
const POINTS_AT_OTHERS = /\b(all|none|both|neither|either) of (the )?(above|these|the choices|the options)\b|\b[A-D] and [A-D]\b|\bonly [A-D]\b/i;

/** The verdict an explanation opens with ("B is correct", "Tama ang B", "B ang tama"): its letter is relettered. */
const VERDICT = /^((?:the (?:correct )?answer is|tama ang|(?:ang )?(?:tamang )?sagot ay) )?\b([A-D])\b(?= is\b| ang\b|[:.,])/i;

/**
 * A choice named by its letter after the verdict ("C stops before dividing", "not difficult (B)"). Relettering these
 * would also change "vitamin C", so the question keeps its order instead; a wrong guess here only costs a shuffle.
 * An "A" that opens a sentence is taken as the article, unless a verb or "and" follows it.
 */
const NAMES_A_CHOICE = /\b[B-D]\b|[a-z,;(] ?A\b|\bA (is|was|and|or|has|does|uses|ang|ay|at|o)\b/;

export const keepsOrder = (q: Pick<Question, 'choices' | 'explanation'>) =>
  q.choices.some((c) => POINTS_AT_OTHERS.test(c.text)) || NAMES_A_CHOICE.test(q.explanation.replace(VERDICT, ''));

/** The order to show the choices in, as original keys. */
export function choiceOrder(q: Pick<Question, 'choices' | 'explanation'>, rng: () => number = Math.random): Key[] {
  const keys = q.choices.map((c) => c.key);
  return keepsOrder(q) ? keys : shuffle(keys, rng);
}

/** The question as shown: choices relettered A to D in `order`, the answer and the explanation's verdict to match. */
export function shown(q: Question, order: readonly Key[] | undefined): Question {
  if (!order) return q;
  const choices = order.map((k, i) => ({ key: KEYS[i], text: q.choices.find((c) => c.key === k)?.text ?? '' }));
  const at = q.answer === null ? -1 : order.indexOf(q.answer);
  const explanation = q.explanation.replace(VERDICT, (_, lead: string | undefined, k: string) => (lead ?? '') + KEYS[order.indexOf(k.toUpperCase() as Key)]);
  return { ...q, choices, explanation, answer: at < 0 ? null : KEYS[at] };
}

/** The original key behind the letter she picked. */
export const originalKey = (order: readonly Key[] | undefined, letter: Key): Key => (order ? (order[KEYS.indexOf(letter)] ?? letter) : letter);
