import { useMemo } from 'react';
import { useAttempts, useQuestionMap, useSettings } from '../../db/hooks';
import { isCorrect, recentPartScores } from '../../domain/scoring';
import { dayKey, studyDays } from '../../domain/dates';

/** Everything Home and Progress derive from attempts. Recomputed when data changes. */
export function useStats() {
  const qmap = useQuestionMap();
  const attempts = useAttempts();
  const settings = useSettings();
  return useMemo(() => {
    if (!qmap || !attempts || !settings) return undefined;
    const today = dayKey(new Date());
    const parts = recentPartScores(attempts, qmap);
    // Answers per study day (blank mock items left out): the streak reads its keys, the activity grid its counts.
    const { days, today: todayAttempts } = studyDays(attempts, today);
    const todayCorrect = todayAttempts.filter((a) => isCorrect(a, qmap.get(a.questionId))).length;
    const hasQuestions = [...qmap.values()].some((q) => !q.deleted);
    return { qmap, attempts, settings, today, parts, days, todayAttempts, todayCorrect, hasQuestions };
  }, [qmap, attempts, settings]);
}
