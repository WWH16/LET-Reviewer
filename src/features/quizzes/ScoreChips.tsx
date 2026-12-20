import { Link } from 'react-router-dom';
import { fmtDate } from '../../domain/dates';
import type { PastTake } from '../../domain/scoring';
import { scoreTone } from '../../ui/Gauge';

export const takePct = (t: PastTake) => (t.total ? (t.correct / t.total) * 100 : 0);
export const takeLink = (t: PastTake) => `/quizzes/results/${encodeURIComponent(t.id)}`;

/**
 * Past scores in a row, oldest to newest, so a rise or a fall shows at a glance. Each is right over asked
 * (quizzes differ in length) and opens that take. `takes` come newest first, as pastTakes returns them.
 */
export function ScoreChips({ takes }: { takes: PastTake[] }) {
  return (
    <ol className="scores" aria-label="Scores, oldest to newest">
      {takes.toReversed().map((t) => (
        <li key={t.id}>
          <Link className={`num ${scoreTone(takePct(t))}`} to={takeLink(t)} data-tip={`${Math.round(takePct(t))}%, ${fmtDate(t.at)}`}>
            {t.correct}/{t.total}
            <span className="sr-only">, {fmtDate(t.at)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
