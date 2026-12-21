import { PASSING_AVERAGE } from '../../domain/let-config';
import { parseDay } from '../../domain/dates';
import { pct, type Tally } from '../../domain/scoring';
import { scoreTone } from '../../ui/Gauge';

const day = (d: string) => parseDay(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/**
 * Percent right each week, oldest first, over faint lines at 0, 50 and 100% and the dashed passing average.
 * A week with no answers has no dot, and the line breaks there. Each week shows its count on hover.
 */
export function WeekChart({ weeks }: { weeks: { week: string; tally: Tally }[] }) {
  const x = (i: number) => ((i + 0.5) / weeks.length) * 100;
  const runs: string[][] = [[]];
  weeks.forEach((w, i) => {
    const p = pct(w.tally);
    if (p === null) runs.push([]);
    else runs.at(-1)!.push(`${x(i)},${100 - p}`);
  });
  return (
    <figure className="score-chart week-chart">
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
          {runs
            .filter((r) => r.length > 1)
            .map((r) => (
              <polyline key={r[0]} points={r.join(' ')} />
            ))}
        </svg>
        <ol aria-label="Percent right each week, oldest first">
          {weeks.map((w, i) => {
            const p = pct(w.tally);
            const text = `${i === weeks.length - 1 ? 'This week so far' : `Week of ${day(w.week)}`}: ${
              p === null ? 'no answers' : `${Math.round(p)}%, ${w.tally.correct} of ${w.tally.total} right`
            }`;
            return (
              <li key={w.week} data-tip={text}>
                {p !== null && <i className={scoreTone(p)} style={{ bottom: `${p}%` }} />}
                <span className="sr-only">{text}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <figcaption className="spread caption">
        <span>Week of {day(weeks[0].week)}</span>
        <span>This week</span>
      </figcaption>
    </figure>
  );
}
