import { useMemo, useSyncExternalStore } from 'react';
import { useAttempts, useQuestionMap, useSettings } from '../../db/hooks';
import { recentPartScores } from '../../domain/scoring';
import { dayKey, studyDays } from '../../domain/dates';

const watchDay = (look: () => void) => {
  const t = setInterval(look, 60_000);
  document.addEventListener('visibilitychange', look);
  return () => {
    clearInterval(t);
    document.removeEventListener('visibilitychange', look);
  };
};
/** Today's study day, also in an app left open overnight: looked at each minute, and when she comes back to it. */
const useToday = () => useSyncExternalStore(watchDay, () => dayKey(new Date()));

/** Everything Home and Progress derive from attempts. Recomputed when data changes, and when a new day starts. */
export function useStats() {
  const qmap = useQuestionMap();
  const attempts = useAttempts();
  const settings = useSettings();
  const today = useToday();
  return useMemo(() => {
    if (!qmap || !attempts || !settings) return undefined;
    const parts = recentPartScores(attempts, qmap);
    // Answers per study day (blank mock items left out): the streak reads its keys, Stats its counts.
    const days = studyDays(attempts);
    const hasQuestions = [...qmap.values()].some((q) => !q.deleted);
    return { qmap, attempts, settings, today, parts, days, hasQuestions };
  }, [qmap, attempts, settings, today]);
}
