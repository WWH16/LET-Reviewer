// Accuracy and the projected LET rating (plan §3, §6.6, §8.4).

import { LEVEL_WEIGHTS, PART_FLOOR, PASSING_AVERAGE, paceMs } from './let-config';
import { shown } from './choices';
import { DEMO_PREFIX } from './demo';
import { addDays, dayKey, parseDay } from './dates';
import type { Area, Attempt, Level, MockExam, Question, QuizTake } from './types';

/** Item i of an exam as it was shown, with the exam's choice order. */
export const examItem = (e: MockExam, i: number, qmap: ReadonlyMap<string, Question>) => {
  const q = qmap.get(e.itemIds[i]);
  return q && shown(q, e.orders?.[i]);
};

export function examScore(e: MockExam, qmap: ReadonlyMap<string, Question>) {
  let correct = 0;
  e.itemIds.forEach((_, i) => {
    const q = examItem(e, i, qmap);
    if (q && q.answer !== null && e.answers[String(i + 1)] === q.answer) correct++;
  });
  return { correct, total: e.itemIds.length, pct: e.itemIds.length ? (correct / e.itemIds.length) * 100 : 0 };
}

/** `null` when the question has no key or is gone, so the attempt cannot be scored. */
export function isCorrect(a: Attempt, q: Question | undefined): boolean | null {
  if (!q || q.deleted || q.answer === null) return null;
  return a.chosen === q.answer;
}

/** One quiz take, rebuilt from its answers. */
export interface PastTake {
  id: string;
  quizId: string;
  /** When its last answer was given. */
  at: string;
  correct: number;
  /** Questions answered in it; ones not reached left no answer. */
  total: number;
  attempts: Attempt[];
}

/** Answers further apart than this, in a quiz answered before takes were recorded, belong to two takes. */
const LEGACY_GAP_MS = 30 * 60 * 1000;

/**
 * Every quiz take with answers, newest first. Quiz answers from before takes were recorded are grouped the
 * way they were given: one run of answers in one quiz is one take, until the quiz changes, 30 minutes pass,
 * or a question comes up again (a take asks each question once). Sample answers stay out.
 */
export function pastTakes(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>): PastTake[] {
  const byTake = new Map<string, Attempt[]>();
  for (const a of attempts) if (a.takeId) byTake.set(a.takeId, [...(byTake.get(a.takeId) ?? []), a]);

  // ponytail: a heuristic for old answers only; two takes of one quiz within 30 minutes that never repeat a
  // question read as one. New answers carry their take id, so this stops mattering as history grows.
  const legacy = attempts.filter((a) => !a.takeId && a.mode === 'quiz' && !a.id.startsWith(DEMO_PREFIX)).sort((a, b) => (a.at < b.at ? -1 : 1));
  let run: Attempt[] = [];
  const close = () => run.length && byTake.set(`legacy-${run[0].id}`, run);
  for (const a of legacy) {
    const prev = run[run.length - 1];
    const quiz = questions.get(a.questionId)?.quizId;
    if (prev && (quiz !== questions.get(prev.questionId)?.quizId || Date.parse(a.at) - Date.parse(prev.at) > LEGACY_GAP_MS || run.some((x) => x.questionId === a.questionId))) {
      close();
      run = [];
    }
    run.push(a);
  }
  close();

  return [...byTake]
    .map(([id, list]) => ({
      id,
      quizId: questions.get(list[0].questionId)?.quizId ?? '',
      at: list.reduce((m, a) => (a.at > m ? a.at : m), list[0].at),
      correct: list.filter((a) => isCorrect(a, questions.get(a.questionId))).length,
      total: list.length,
      attempts: list,
    }))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
}

/** The takes that have a score: finished or ended. One of the `open` ones with questions left has none yet. */
export function scoredTakes(takes: readonly PastTake[], open: readonly Pick<QuizTake, 'id' | 'items' | 'results'>[]): PastTake[] {
  const going = new Set(open.filter((t) => t.results.length < t.items.length).map((t) => t.id));
  return takes.filter((t) => !going.has(t.id));
}

export interface Tally {
  correct: number;
  total: number;
}

export const pct = (t: Tally | undefined): number | null => (t && t.total ? (t.correct / t.total) * 100 : null);

export function tallyBy(
  attempts: readonly Attempt[],
  questions: ReadonlyMap<string, Question>,
  keyOf: (q: Question) => string,
): Map<string, Tally> {
  const out = new Map<string, Tally>();
  for (const a of attempts) {
    const q = questions.get(a.questionId);
    const ok = isCorrect(a, q);
    if (ok === null || !q) continue;
    const k = keyOf(q);
    const t = out.get(k) ?? { correct: 0, total: 0 };
    t.total++;
    if (ok) t.correct++;
    out.set(k, t);
  }
  return out;
}

// ponytail: the rating uses each part's most recent 150 scored answers (one exam's worth),
// so it tracks current ability. Weight mock answers more if practice scores run high.
const RECENT = 150;

/** Each question's latest graded answer: true if right, false if wrong. Unanswered questions are absent. */
export function lastResults(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>): Map<string, boolean> {
  const out = new Map<string, boolean>();
  const at = new Map<string, string>();
  for (const a of attempts) {
    const ok = isCorrect(a, questions.get(a.questionId));
    if (ok === null) continue;
    const prev = at.get(a.questionId);
    if (prev === undefined || a.at >= prev) {
      at.set(a.questionId, a.at);
      out.set(a.questionId, ok);
    }
  }
  return out;
}

/** How many times each question was answered wrong or left blank. Questions never missed are absent. */
export function missCounts(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of attempts) if (isCorrect(a, questions.get(a.questionId)) === false) out.set(a.questionId, (out.get(a.questionId) ?? 0) + 1);
  return out;
}

/** Each part's most recent 150 scored answers, newest first: the window the rating and Progress use. */
export function recentByArea(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>) {
  const byArea = new Map<Area, Attempt[]>();
  const sorted = [...attempts].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  for (const a of sorted) {
    const q = questions.get(a.questionId);
    if (!q || isCorrect(a, q) === null) continue;
    const list = byArea.get(q.area) ?? [];
    if (list.length < RECENT) list.push(a);
    byArea.set(q.area, list);
  }
  return byArea;
}

export function recentPartScores(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>) {
  const byArea = recentByArea(attempts, questions);
  const out: Partial<Record<Area, { pct: number; total: number }>> = {};
  for (const [area, list] of byArea) {
    const correct = list.filter((a) => isCorrect(a, questions.get(a.questionId))).length;
    out[area] = { pct: (correct / list.length) * 100, total: list.length };
  }
  return out;
}

/**
 * Each subject's score, by 'area/subject', over its part's most recent 150 answers. Every screen shows this one.
 * A subject with none among those keeps the score of its older answers.
 */
export function subjectScores(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>): Map<string, Tally> {
  const subject = (q: Question) => `${q.area}/${q.subarea}`;
  const recent = [...recentByArea(attempts, questions).values()].flat();
  return new Map([...tallyBy(attempts, questions, subject), ...tallyBy(recent, questions, subject)]);
}

export interface Rating {
  /** Weighted average, or null if a part has no data yet. */
  rating: number | null;
  missing: Area[];
  belowFloor: Area[];
  /** Within 5 points of the 50% floor. */
  nearFloor: Area[];
  passes: boolean | null;
}

export function projectedRating(level: Level, parts: Partial<Record<Area, number | null>>): Rating {
  const weights = LEVEL_WEIGHTS[level];
  const missing: Area[] = [];
  const belowFloor: Area[] = [];
  const nearFloor: Area[] = [];
  let sum = 0;
  for (const [area, w] of Object.entries(weights) as [Area, number][]) {
    const p = parts[area];
    if (p === null || p === undefined) {
      missing.push(area);
      continue;
    }
    sum += p * w;
    if (p < PART_FLOOR) belowFloor.push(area);
    else if (p < PART_FLOOR + 5) nearFloor.push(area);
  }
  const rating = missing.length ? null : sum;
  return {
    rating,
    missing,
    belowFloor,
    nearFloor,
    passes: rating === null ? null : rating >= PASSING_AVERAGE && belowFloor.length === 0,
  };
}

/**
 * Her usual seconds per quiz question in each part, beside what the LET gives for one, the part with the least time to
 * spare first. The median, so a question left open does not count as slow. Mock items have no time of their own.
 */
export function paceByPart(attempts: readonly Attempt[], questions: ReadonlyMap<string, Question>) {
  const timed = attempts.filter((a) => a.ms !== null);
  return [...recentByArea(timed, questions)]
    .map(([area, list]) => {
      const median = list.map((a) => a.ms!).sort((a, b) => a - b)[list.length >> 1];
      return { area, seconds: Math.round(median / 1000), allowed: paceMs(area) / 1000 };
    })
    .sort((a, b) => b.seconds / b.allowed - a.seconds / a.allowed);
}

/** Seconds spent on each answered item of an exam, beside what the LET gives for one. `null` when there is no time to tell. */
export function examPace(e: MockExam) {
  const ms = e.form === 'digital' ? e.elapsedMs : (e.totalMin ?? 0) * 60000;
  const answered = Object.values(e.answers).filter((k) => k !== null).length;
  const seconds = answered && Math.round(ms / answered / 1000);
  return seconds ? { seconds, allowed: paceMs(e.part) / 1000 } : null;
}

export interface WeakSubject {
  area: Area;
  subarea: string;
  tally: Tally;
}

/** Her subjects, lowest-scoring first, each with a score from at least `minAttempts` answers. */
export function weakestSubjects(
  attempts: readonly Attempt[],
  questions: ReadonlyMap<string, Question>,
  minAttempts = 3,
): WeakSubject[] {
  return [...subjectScores(attempts, questions)]
    .filter(([, t]) => t.total >= minAttempts)
    .sort(([, a], [, b]) => pct(a)! - pct(b)! || b.total - a.total)
    .map(([k, tally]) => {
      const [area, subarea] = k.split('/') as [Area, string];
      return { area, subarea, tally };
    });
}

/** The Monday a day's week starts on. */
export const weekOf = (day: string) => addDays(day, -((parseDay(day).getDay() + 6) % 7));

/** Right and answered in each of the last `weeks` weeks (Monday to Sunday), oldest first. `keep` picks the questions. */
export function weeklyScores(
  attempts: readonly Attempt[],
  questions: ReadonlyMap<string, Question>,
  today: string,
  weeks: number,
  keep: (q: Question) => boolean = () => true,
): { week: string; tally: Tally }[] {
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(weekOf(today), -7 * (weeks - 1 - i)), tally: { correct: 0, total: 0 } }));
  const at = new Map(out.map((w) => [w.week, w.tally]));
  for (const a of attempts) {
    const q = questions.get(a.questionId);
    const ok = isCorrect(a, q);
    const t = ok === null || !keep(q!) ? undefined : at.get(weekOf(dayKey(a.at)));
    if (!t) continue;
    t.total++;
    if (ok) t.correct++;
  }
  return out;
}
