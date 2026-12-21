import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useAnnounce } from '../../ui/Status';
import { PARTS, PASSING_AVERAGE, partsFor } from '../../domain/let-config';
import { pct, recentByArea, weakestSubjects, weekOf, weeklyScores } from '../../domain/scoring';
import { streak } from '../../domain/dates';
import { useStats } from './useStats';
import { btn } from '../../ui/btn';
import { scoreTone } from '../../ui/Gauge';
import { Empty } from '../../ui/Empty';
import { loadDemoData } from '../../db/repo';
import { AsyncButton } from '../../ui/AsyncButton';
import { subareaName } from '../../domain/subjects';
import { WeekChart } from './WeekChart';

const WEEKS = 8;
const points = (n: number) => `${n} point${n === 1 ? '' : 's'}`;
/** How far a score is from the passing average, in points. */
const toPassing = (p: number) => {
  const d = Math.round(p) - PASSING_AVERAGE;
  return d === 0 ? `At ${PASSING_AVERAGE}%` : d < 0 ? `${points(-d)} to ${PASSING_AVERAGE}%` : `${points(d)} over ${PASSING_AVERAGE}%`;
};

/** A score as a bar, with a mark at the passing average. */
const Meter = ({ value }: { value: number }) => (
  <span className={`meter ${scoreTone(value)}`} aria-hidden="true">
    <i style={{ width: `${value}%` }} />
  </span>
);

/** Four numbers, the score each week, and every subject from weakest up: all on one screen. */
export function Progress() {
  const stats = useStats();
  const announce = useAnnounce();
  if (!stats) return <Page title="Stats">{null}</Page>;
  const { attempts, qmap, settings, parts, days, today } = stats;

  if (!attempts.length)
    return (
      <Page title="Stats">
        <Empty icon="stats" title="No answers yet" text="Your score each week and each subject show here after your first answers.">
          <Link className={btn.primary} to="/quizzes">
            Take a quiz
          </Link>
          <AsyncButton className={btn.secondary} onClick={async () => announce(`Added ${await loadDemoData()} sample answers`)}>
            Add sample answers
          </AsyncButton>
        </Empty>
      </Page>
    );

  // The score: each part's last 150 answers together, the same window as the rating and the subjects below.
  const levelParts = partsFor(settings.level);
  const recent = levelParts.map((a) => parts[a]).filter((v) => v !== undefined);
  const answered = recent.reduce((s, v) => s + v.total, 0);
  const right = Math.round(recent.reduce((s, v) => s + (v.pct * v.total) / 100, 0));
  const score = answered ? (right / answered) * 100 : null;
  const bySubject = weakestSubjects([...recentByArea(attempts, qmap).values()].flat(), qmap);

  const monday = weekOf(today);
  const answers = [...days.values()].reduce((s, n) => s + n, 0);
  const thisWeek = [...days].filter(([d]) => d >= monday);
  const run = streak(days, today);

  return (
    <Page title="Stats" wide>
      <div className="stats-kpis">
        <section className="tile stat-kpi" aria-labelledby="kpi-correct">
          <h2 id="kpi-correct" className="stat-label">
            Correct
          </h2>
          <p className="figure num">{score === null ? '–' : `${Math.round(score)}%`}</p>
          {score !== null && <Meter value={score} />}
          <p className="caption">{score === null ? 'No scored answers yet' : toPassing(score)}</p>
        </section>
        <section className="tile stat-kpi" aria-labelledby="kpi-answers">
          <h2 id="kpi-answers" className="stat-label">
            Answers
          </h2>
          <p className="figure num">{answers}</p>
          <p className="caption">{thisWeek.reduce((s, [, n]) => s + n, 0)} this week</p>
        </section>
        <section className="tile stat-kpi" aria-labelledby="kpi-days">
          <h2 id="kpi-days" className="stat-label">
            Study days
          </h2>
          <p className="figure num">{days.size}</p>
          <p className="caption">{thisWeek.length} this week</p>
        </section>
        <section className="tile stat-kpi" aria-labelledby="kpi-streak">
          <h2 id="kpi-streak" className="stat-label">
            Week streak
          </h2>
          <p className="figure num">{run}</p>
          <p className="caption">{run === 1 ? 'Day' : 'Days'} in a row</p>
        </section>
      </div>

      <div className="stats-main">
        <section className="tile" aria-labelledby="pr-weeks">
          <h2 id="pr-weeks">Correct each week</h2>
          <WeekChart weeks={weeklyScores(attempts, qmap, today, WEEKS)} />
        </section>

        <section className="tile" aria-labelledby="pr-subjects">
          <h2 id="pr-subjects">By subject</h2>
          {bySubject.length === 0 ? (
            <p className="muted">Subjects show here after 3 or more answers each.</p>
          ) : (
            <ul className="stat-rows list-plain">
              {bySubject.map((w) => {
                const p = pct(w.tally)!;
                return (
                  <li key={`${w.area}-${w.subarea}`}>
                    <div className="spread">
                      <Link to={`/quizzes/${w.area}/${w.subarea}`} data-tip={PARTS[w.area].name}>
                        {subareaName(w.subarea)}
                      </Link>
                      <span className={`num attempts-pct ${scoreTone(p)}`}>{Math.round(p)}%</span>
                    </div>
                    <Meter value={p} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Page>
  );
}
