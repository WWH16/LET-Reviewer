import { useMemo } from 'react';
import { useAttempts, useMeta, useQuestionMap } from '../../db/hooks';
import { groupQuizzes } from '../../domain/quiz';
import { lastResults, missCounts, pastTakes, scoredTakes } from '../../domain/scoring';
import { partsFor } from '../../domain/let-config';
import { subjectsOf } from '../../domain/subjects';
import type { QuizTake, Settings } from '../../domain/types';

/**
 * Every quiz, each question's latest result and how often it was missed, and every take with a score, for the Quizzes
 * screens. `started` has the takes still in progress too. `undefined` while loading.
 */
export function useQuizzes() {
  const qmap = useQuestionMap();
  const attempts = useAttempts();
  const open = useMeta<QuizTake[]>('quizTakes', []);
  return useMemo(() => {
    if (!qmap || !attempts || !open) return undefined;
    const started = pastTakes(attempts, qmap);
    const takes = scoredTakes(started, open);
    return { quizzes: groupQuizzes(qmap.values()), last: lastResults(attempts, qmap), misses: missCounts(attempts, qmap), takes, started, qmap };
  }, [qmap, attempts, open]);
}

/** Every subject that has a quiz, part by part, with its quizzes and how often its latest answers were right. */
export function subjectStats(data: NonNullable<ReturnType<typeof useQuizzes>>, settings: Settings) {
  return partsFor(settings.level).flatMap((area) =>
    subjectsOf(area, settings.subjects, data.qmap.values())
      .map((s) => {
        const quizzes = data.quizzes.filter((z) => z.area === area && z.subarea === s.id);
        const ids = quizzes.flatMap((z) => z.questions.map((q) => q.id));
        return { ...s, area, quizzes, questions: ids.length, acc: accuracy(ids, data.last) };
      })
      .filter((s) => s.quizzes.length > 0),
  );
}

export type SubjectStat = ReturnType<typeof subjectStats>[number];

/** "1 question", "3 questions". */
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : word.endsWith('z') ? 'zes' : 's'}`;

/** How often her latest answers to these questions were right. `pct` null before any is answered. */
export function accuracy(ids: readonly string[], last: ReadonlyMap<string, boolean>) {
  const answered = ids.filter((id) => last.has(id));
  const right = answered.filter((id) => last.get(id)).length;
  return { answered: answered.length, right, pct: answered.length ? (right / answered.length) * 100 : null };
}
