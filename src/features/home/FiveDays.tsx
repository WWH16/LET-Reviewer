import { Link } from 'react-router-dom';
import { addDays, parseDay, streak } from '../../domain/dates';
import { Icon } from '../../ui/Icon';

/**
 * The streak, over the last five days ending today: a filled dot on each day studied and a ring on today.
 * The number is the whole streak, so it can be more than five.
 */
export function FiveDays({ days, today }: { days: ReadonlyMap<string, number>; today: string }) {
  const last = Array.from({ length: 5 }, (_, i) => addDays(today, i - 4));
  const run = streak(days, today);
  const doneToday = days.has(today);

  return (
    <section className="tile" aria-labelledby="streak-title">
      <h2 id="streak-title">Streak</h2>
      <p className="streak-figure">
        <Icon name="fire" filled={doneToday} />
        <span className="figure">{run}</span>
        <span>{run === 1 ? 'day' : 'days'} in a row</span>
      </p>
      <ol className="five-days" aria-label="Last 5 days">
        {last.map((day) => {
          const d = parseDay(day);
          const done = days.has(day);
          return (
            <li key={day} className={done ? 'is-done' : undefined} aria-current={day === today ? 'date' : undefined}>
              <span aria-hidden="true">{d.toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <span className="day-dot">
                {done && <Icon name="check" />}
                <span className="sr-only">
                  {d.toLocaleDateString(undefined, { weekday: 'long' })}: {done ? 'studied' : 'not studied'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {/* Loss aversion: a streak not yet kept today is framed as about to be lost, and leads to a quiz. */}
      {run > 0 && !doneToday ? (
        <Link to="/quizzes">Ends tonight. Take a quiz to keep it</Link>
      ) : (
        <p className="muted">{doneToday ? 'Today is done.' : 'Answer one question today to start.'}</p>
      )}
    </section>
  );
}
