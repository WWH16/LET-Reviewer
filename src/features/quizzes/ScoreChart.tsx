import { Link } from 'react-router-dom';
import { PASSING_AVERAGE } from '../../domain/let-config';
import { fmtDate } from '../../domain/dates';
import type { PastTake } from '../../domain/scoring';
import { scoreTone } from '../../ui/Gauge';
import { takeLink, takePct } from './ScoreChips';

const SHOWN = 20;

/**
 * The latest takes as a line, oldest to newest, in percent, since quizzes differ in length. A dashed line marks the
 * passing average. Each take is a column to hover or tap, and opens its results.
 */
export function ScoreChart({ takes, name }: { takes: PastTake[]; name: (t: PastTake) => string }) {
  const shown = takes.slice(0, SHOWN).toReversed();
  const x = (i: number) => ((i + 0.5) / shown.length) * 100;
  return (
    <figure className="score-chart">
      <div className="score-plot">
        {[0, 50, 100].map((v) => (
          <span key={v} className="score-grid" style={{ bottom: `${v}%` }} aria-hidden="true">
            {v}%
          </span>
        ))}
        <span className="score-grid is-passing" style={{ bottom: `${PASSING_AVERAGE}%` }} aria-hidden="true">
          {PASSING_AVERAGE}%
        </span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={shown.map((t, i) => `${x(i)},${100 - takePct(t)}`).join(' ')} />
        </svg>
        <ol aria-label="Scores, oldest to newest">
          {shown.map((t) => {
            const text = `${name(t)}, ${Math.round(takePct(t))}%, ${fmtDate(t.at)}`;
            return (
              <li key={t.id}>
                <Link to={takeLink(t)} aria-label={text} data-tip={text}>
                  <i className={scoreTone(takePct(t))} style={{ bottom: `${takePct(t)}%` }} />
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
      <figcaption className="spread caption">
        <span>{fmtDate(shown[0].at)}</span>
        {shown.length > 1 && <span>{fmtDate(shown.at(-1)!.at)}</span>}
      </figcaption>
    </figure>
  );
}
