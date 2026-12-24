import { Link } from 'react-router-dom';
import { addDays, parseDay, streak } from '../../domain/dates';
import { Icon } from '../../ui/Icon';
import { PARTS, Snowman } from '../../ui/snow/Snowman';
import { useSnow } from '../../ui/snow/season';

/**
 * The streak, and this week from Monday to Sunday: a check on each day studied and a ring on today. While it snows, the
 * streak builds a snowman too, and the card says what tomorrow adds.
 */
export function WeekStreak({ days, today }: { days: ReadonlyMap<string, number>; today: string }) {
  const monday = addDays(today, -((parseDay(today).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const run = streak(days, today);
  const doneToday = days.has(today);
  const snowing = useSnow();

  return (
    <section className="tile" aria-labelledby="streak-title">
      <h2 id="streak-title">Week streak</h2>
      <div className="week">
        <div className="stack-sm">
          <p className="streak-figure">
            <Icon name="fire" filled={doneToday} />
            <span className="figure">{run}</span>
            <span>{run === 1 ? 'day' : 'days'} in a row</span>
          </p>
          {/* Loss aversion: a streak not yet kept today is framed as about to be lost, and leads to a quiz. */}
          {!doneToday &&
            (run > 0 ? (
              <Link to="/quizzes">Ends tonight. Take a quiz to keep it</Link>
            ) : (
              <p className="muted">{snowing ? 'Answer one question to start your snowman.' : 'Answer one question today to start.'}</p>
            ))}
          {doneToday && snowing && (
            <p className="muted">
              {run < PARTS.length ? (
                <>
                  Tomorrow<span className="sr-only">, on your snowman</span>: {PARTS[run]}
                </>
              ) : (
                'Your snowman is complete.'
              )}
            </p>
          )}
        </div>
        <ol className="week-days" aria-label="This week">
          {week.map((day) => {
            const d = parseDay(day);
            const done = days.has(day);
            return (
              <li key={day} className={done ? 'is-done' : undefined} aria-current={day === today ? 'date' : undefined}>
                <span aria-hidden="true">{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                <span className="day-dot">
                  {done && <Icon name="check" />}
                  <span className="sr-only">
                    {d.toLocaleDateString(undefined, { weekday: 'long' })}: {done ? 'studied' : day > today ? 'still ahead' : 'not studied'}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {snowing && <Snowman day={run} />}
    </section>
  );
}
