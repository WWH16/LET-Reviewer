import { useId, useState } from 'react';
import { PASSING_AVERAGE } from '../../domain/let-config';
import { parseDay } from '../../domain/dates';
import { pct, type Tally } from '../../domain/scoring';
import { scoreTone } from '../../ui/Gauge';

const day = (d: string) => parseDay(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/**
 * Percent right each week, oldest first, over faint lines at 0, 50 and 100% and the dashed passing average.
 * A week with no answers has no dot, and the line breaks there. The words over the chart give one week's numbers: this
 * week's, until she points at, taps or arrows to another. The weeks are radio buttons, so Tab stops at the chart once.
 */
export function WeekChart({ weeks }: { weeks: { week: string; tally: Tally }[] }) {
  const name = useId();
  const [shown, setShown] = useState(weeks.length - 1);
  const words = (i: number) => {
    const { week, tally } = weeks[i];
    const p = pct(tally);
    return `${i === weeks.length - 1 ? 'This week so far' : `Week of ${day(week)}`}: ${p === null ? 'no answers' : `${Math.round(p)}%, ${tally.correct} of ${tally.total} right`}`;
  };
  const x = (i: number) => ((i + 0.5) / weeks.length) * 100;
  const runs: string[][] = [[]];
  weeks.forEach((w, i) => {
    const p = pct(w.tally);
    if (p === null) runs.push([]);
    else runs.at(-1)!.push(`${x(i)},${100 - p}`);
  });
  return (
    <figure className="score-chart week-chart">
      <p className="week-now">{words(shown)}</p>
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
        <fieldset>
          <legend className="sr-only">Percent right each week, oldest first</legend>
          {weeks.map((w, i) => {
            const p = pct(w.tally);
            return (
              <label key={w.week} onPointerEnter={() => setShown(i)}>
                <input type="radio" className="sr-only" name={name} checked={i === shown} onChange={() => setShown(i)} />
                {p !== null && <i className={scoreTone(p)} style={{ bottom: `${p}%` }} />}
                <span className="sr-only">{words(i)}</span>
              </label>
            );
          })}
        </fieldset>
      </div>
      <figcaption className="spread caption">
        <span>Week of {day(weeks[0].week)}</span>
        <span>This week</span>
      </figcaption>
    </figure>
  );
}
