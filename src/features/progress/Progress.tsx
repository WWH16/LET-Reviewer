import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useAnnounce } from '../../ui/Status';
import { PARTS, PASSING_AVERAGE, partsFor } from '../../domain/let-config';
import { paceByPart, pct, weakestSubjects, weekOf, weeklyScores } from '../../domain/scoring';
import { useStats } from './useStats';
import { btn } from '../../ui/btn';
import { scoreTone } from '../../ui/Gauge';
import { IconTile } from '../../ui/IconTile';
import { Empty } from '../../ui/Empty';
import { loadDemoData } from '../../db/repo';
import { AsyncButton } from '../../ui/AsyncButton';
import { subareaName } from '../../domain/subjects';
import { WeekChart } from './WeekChart';
import { Select } from '../../ui/Select';

const WEEKS = 8;
const points = (n: number) => `${n} point${n === 1 ? '' : 's'}`;
/** How far a score is from the passing average, in points. */
const toPassing = (p: number) => {
  const d = Math.round(p) - PASSING_AVERAGE;
  return d === 0 ? `At ${PASSING_AVERAGE}%` : d < 0 ? `${points(-d)} to ${PASSING_AVERAGE}%` : `${points(d)} over ${PASSING_AVERAGE}%`;
};

/** The same distance, short, for a row whose scale already marks the passing average. */
const gapText = (p: number) => {
  const d = Math.round(p) - PASSING_AVERAGE;
  return d === 0 ? 'Passing' : d < 0 ? `${points(-d)} to go` : `${points(d)} over`;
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
  // The chart's subject, as 'area/subarea'; empty for all subjects.
  const [subject, setSubject] = useState('');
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
  const bySubject = weakestSubjects(attempts, qmap);

  const monday = weekOf(today);
  const answers = [...days.values()].reduce((s, n) => s + n, 0);
  const thisWeek = [...days].filter(([d]) => d >= monday);
  const pace = paceByPart(attempts, qmap).find((p) => levelParts.includes(p.area));

  // The subjects you have answered, by part, for the chart's filter.
  const answeredIn = new Set(
    attempts
      .map((a) => qmap.get(a.questionId))
      .filter((q) => q !== undefined)
      .map((q) => `${q.area}/${q.subarea}`),
  );
  const weeks = weeklyScores(attempts, qmap, today, WEEKS, subject ? (q) => `${q.area}/${q.subarea}` === subject : undefined);

  return (
    <Page title="Stats" wide>
      <div className="stats-top">
        <div className="stats-kpis">
          <section className="tile stat-kpi" aria-labelledby="kpi-correct">
            <div className="spread">
              <h2 id="kpi-correct" className="stat-label">
                Correct
              </h2>
              <IconTile icon="check" tone="olive" />
            </div>
            <p className="figure num">{score === null ? '–' : `${Math.round(score)}%`}</p>
            {score !== null && <Meter value={score} />}
            <p className="caption">{score === null ? 'No scored answers yet' : toPassing(score)}</p>
          </section>
          <section className="tile stat-kpi" aria-labelledby="kpi-answers">
            <div className="spread">
              <h2 id="kpi-answers" className="stat-label">
                Answers
              </h2>
              <IconTile icon="pencil" />
            </div>
            <p className="figure num">{answers}</p>
            <p className="caption">{thisWeek.reduce((s, [, n]) => s + n, 0)} this week</p>
          </section>
          <section className="tile stat-kpi" aria-labelledby="kpi-days">
            <div className="spread">
              <h2 id="kpi-days" className="stat-label">
                Study days
              </h2>
              <IconTile icon="calendar" tone="plum" />
            </div>
            <p className="figure num">{days.size}</p>
            <p className="caption">{thisWeek.length} this week</p>
          </section>
          <section className="tile stat-kpi" aria-labelledby="kpi-pace">
            <div className="spread">
              <h2 id="kpi-pace" className="stat-label">
                Pace
              </h2>
              <IconTile icon="timer" />
            </div>
            <p className={`figure num${pace && pace.seconds > pace.allowed ? ' is-low' : ''}`}>{pace ? `${pace.seconds} s` : '–'}</p>
            <p className="caption">
              {pace ? `per question in ${PARTS[pace.area].name}. The LET allows ${pace.allowed} s.` : 'No quiz answers yet'}
            </p>
          </section>
        </div>

        <section className="tile" aria-labelledby="pr-weeks">
          <div className="spread">
            <h2 id="pr-weeks">Correct each week</h2>
            <label className="sr-only" htmlFor="pr-subject">
              Subject
            </label>
            <Select id="pr-subject" value={subject} onChange={setSubject}>
              <option value="">All subjects</option>
              {levelParts.map((a) => {
                const ids = [...answeredIn]
                  .filter((k) => k.startsWith(`${a}/`))
                  .sort((x, y) => subareaName(x.slice(a.length + 1)).localeCompare(subareaName(y.slice(a.length + 1))));
                return (
                  ids.length > 0 && (
                    <optgroup key={a} label={PARTS[a].name}>
                      {ids.map((k) => (
                        <option key={k} value={k}>
                          {subareaName(k.slice(a.length + 1))}
                        </option>
                      ))}
                    </optgroup>
                  )
                );
              })}
            </Select>
          </div>
          {weeks.some((w) => w.tally.total) ? (
            <WeekChart weeks={weeks} />
          ) : (
            <p className="muted">No answers in this subject in the last {WEEKS} weeks.</p>
          )}
        </section>
      </div>

      <section className="tile" aria-labelledby="pr-subjects">
        <h2 id="pr-subjects">By subject</h2>
        {bySubject.length === 0 ? (
          <p className="muted">Subjects show here after 3 or more answers each.</p>
        ) : (
          <div className="gap-parts">
            {levelParts.map((a) => {
              const rows = bySubject.filter((w) => w.area === a);
              return (
                rows.length > 0 && (
                  <div key={a} className="stack-sm">
                    <h3 className="stat-group">{PARTS[a].name}</h3>
                    {/* One scale for every subject, marked at the passing average: the coloured gap is what is left, or how far over. */}
                    <div className="gap-row" aria-hidden="true">
                      <div className="gap-axis">
                        <span style={{ left: 0 }}>0</span>
                        <span style={{ left: '50%' }}>50</span>
                        <b style={{ left: `${PASSING_AVERAGE}%` }}>{PASSING_AVERAGE}%</b>
                        <span style={{ left: '100%' }}>100</span>
                      </div>
                    </div>
                    <ul className="stat-rows list-plain">
                      {rows.map((w) => {
                        const p = pct(w.tally)!;
                        return (
                          <li key={w.subarea} className={`gap-row ${scoreTone(p)}`}>
                            <Link className="gap-name" to={`/quizzes/${w.area}/${w.subarea}`}>
                              {subareaName(w.subarea)}
                            </Link>
                            <span className="gap-value">
                              <strong className="num">{Math.round(p)}%</strong>
                              <span className="caption">{gapText(p)}</span>
                            </span>
                            <span className="gap-track" aria-hidden="true">
                              <i style={{ left: `${Math.min(p, PASSING_AVERAGE)}%`, width: `${Math.abs(PASSING_AVERAGE - p)}%` }} />
                              <em style={{ left: `${p}%` }} />
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )
              );
            })}
          </div>
        )}
      </section>
    </Page>
  );
}
