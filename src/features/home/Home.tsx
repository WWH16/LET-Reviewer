import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useExams } from '../../db/hooks';
import { useUnfinished, type UnfinishedItem } from '../practice/resume';
import { daysBetween, parseDay } from '../../domain/dates';
import { useStats } from '../progress/useStats';
import { count, subjectStats, useQuizzes } from '../quizzes/useQuizzes';
import { examScore } from '../../domain/scoring';
import { nextQuiz } from '../../domain/quiz';
import { dueForReview, newToday, REVIEW_SIZE } from '../../domain/study';
import { partsFor } from '../../domain/let-config';
import { FirstRun } from './FirstRun';
import { WeekStreak } from './WeekStreak';
import { btn } from '../../ui/btn';
import { Gauge } from '../../ui/Gauge';
import { Icon, type IconName } from '../../ui/Icon';

type Mode = { name: string; line: string; icon: IconName; to?: string };

/** How many of each Home shows. The rest are one link away, on Quizzes and Unfinished. */
const SUBJECTS_SHOWN = 6;
const LEFT_SHOWN = 3;

/**
 * Days to the LET and this week's streak, then every way to study, then the work left midway beside a card
 * per subject, weakest first. On a laptop it all fits one screen.
 */
export function Home() {
  const stats = useStats();
  const exams = useExams();
  const pending = useUnfinished();
  const quizData = useQuizzes();

  if (!stats || !exams || !pending || !quizData) return <Page title="Home" titleHidden>{null}</Page>;
  if (!stats.hasQuestions)
    return (
      <Page title="Home">
        <FirstRun />
      </Page>
    );

  const { days, today, settings, qmap } = stats;
  const name = settings.name.trim();

  // Weakest first. A subject with no answers yet has no score to rank, so it goes last.
  const subjects = subjectStats(quizData, settings).sort((a, b) => (a.acc.pct ?? 101) - (b.acc.pct ?? 101));

  // Newest first, as useExams orders them.
  const latest = exams.find((e) => e.status === 'graded');
  const quizzes = quizData.quizzes.length;

  // A new quiz leads: it is how questions come in.
  const modes: Mode[] = [
    { name: 'New quiz', line: 'Pick a subject, ask Claude', icon: 'lightning', to: '/quizzes/new' },
    { name: 'Your quizzes', line: quizzes ? `${count(quizzes, 'quiz')}, by subject` : 'None yet', icon: 'practice', to: '/quizzes' },
    { name: 'Mock exam', line: 'Timed, graded at the end', icon: 'mock', to: '/mock' },
    {
      name: 'Mock results',
      line: latest ? `Latest: ${Math.round(examScore(latest, qmap).pct)}%` : 'None yet',
      icon: 'stats',
      to: latest ? '/mock/results' : undefined,
    },
  ];

  return (
    // You are greeted as the teacher you are about to be: a Licensed Professional Teacher.
    <Page title="Home" heading={name ? `Welcome, ${name}, LPT` : 'Welcome, LPT'} wide>
      <div className="home-top">
        <Countdown
          examDate={settings.examDate}
          today={today}
          target={newToday(stats.attempts, qmap.values(), (q) => partsFor(settings.level).includes(q.area), today, settings.examDate)}
        />
        <WeekStreak days={days} today={today} />
      </div>

      <section className="stack" aria-labelledby="modes-title">
        <h2 id="modes-title" className="kn-section__title">
          Ways to study
        </h2>
        <ul className="modes list-plain">
          {modes.map((m, i) => {
            const body = (
              <>
                <span className={`kn-icon-tile ${['', 'kn-icon-tile--plum', 'kn-icon-tile--olive'][i % 3]}`}>
                  <Icon name={m.icon} />
                </span>
                <span>
                  <span className="setting-name">{m.name}</span>
                  <span className="caption">{m.line}</span>
                </span>
              </>
            );
            return (
              <li key={m.name}>
                {m.to ? (
                  <Link className="kn-card" to={m.to}>
                    {body}
                  </Link>
                ) : (
                  <div className="kn-card">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="home-work">
        <WorkLeft pending={pending} due={dueForReview(stats.attempts, qmap, today).length} />
        {subjects.length > 0 && (
          <section className="stack" aria-labelledby="subjects-title">
            <div className="spread">
              <h2 id="subjects-title" className="kn-section__title">
                By subject
              </h2>
              {subjects.length > SUBJECTS_SHOWN && <Link to="/quizzes">See all {subjects.length}</Link>}
            </div>
            <ul className="subject-cards list-plain">
              {subjects.slice(0, SUBJECTS_SHOWN).map((s) => (
                <li key={`${s.area}-${s.id}`}>
                  <div className="tile">
                    <h3>
                      <Link to={`/quizzes/${s.area}/${s.id}`}>{s.name}</Link>
                    </h3>
                    <Gauge small pct={s.acc.pct} label={s.acc.pct === null ? 'Not taken yet' : 'correct'} />
                    <Link
                      className={`${btn.quiet} kn-btn--sm`}
                      to={`/session?mode=quiz&quiz=${encodeURIComponent(nextQuiz(s.quizzes, quizData.takes)!.id)}`}
                      aria-label={`Take a quiz in ${s.name}`}
                    >
                      Take a quiz
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Page>
  );
}

/**
 * Days until the exam date, on the one dark card, and today's share of the questions not answered yet. With no
 * date, or one gone by, it asks for the date.
 */
function Countdown({ examDate, today, target }: { examDate: string | null; today: string; target: { target: number; done: number } | null }) {
  const left = examDate ? daysBetween(today, examDate) : null;
  const ahead = left !== null && left >= 0;
  const met = !!target && target.done >= target.target;
  return (
    <section className="tile kn-inverse countdown" aria-labelledby="countdown-title">
      <h2 id="countdown-title">Your LET</h2>
      {ahead ? (
        <>
          <p>
            <span className="figure">{left === 0 ? 'Today' : left}</span>{' '}
            {left > 0 && <span className="figure-unit">{left === 1 ? 'day left' : 'days left'}</span>}
          </p>
          <p>{left === 0 ? 'Go claim your LPT.' : parseDay(examDate!).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          {target &&
            (target.target === 0 ? (
              <p className="countdown-target">Every question answered at least once.</p>
            ) : (
              <div className="countdown-target kn-progress kn-progress--block">
                <p>
                  {met && <Icon name="check" />}
                  New questions today: {target.done} of {target.target}
                </p>
                {!met && <progress value={target.done} max={target.target} aria-hidden="true" />}
              </div>
            ))}
        </>
      ) : (
        <>
          <p>{left === null ? 'Set your exam date to count the days down.' : 'Your exam date has passed.'}</p>
          <div className="row">
            <Link className={btn.inverse} to="/settings/exam" state={{ focus: 's-date' }}>
              {left === null ? 'Set exam date' : 'Change exam date'}
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

/** The missed questions due again, then the exams and quizzes left midway, latest first, each ready to continue. */
function WorkLeft({ pending, due }: { pending: UnfinishedItem[]; due: number }) {
  return (
    <section className="stack" aria-labelledby="left-title">
      <div className="spread">
        <h2 id="left-title" className="kn-section__title">
          Work left
        </h2>
        {pending.length > LEFT_SHOWN && <Link to="/unfinished">See all {pending.length}</Link>}
      </div>
      <div className="tile">
        {pending.length || due ? (
          <ul className="list">
            {due > 0 && (
              <li className="work-row">
                <div>
                  <p className="setting-name">Missed questions</p>
                  <p className="caption">
                    {due} due for review today{due > REVIEW_SIZE ? `, ${REVIEW_SIZE} at a time` : ''}
                  </p>
                </div>
                <Link className={btn.primary} to="/session?mode=review" aria-label={`Review ${Math.min(due, REVIEW_SIZE)} missed questions`}>
                  Review
                </Link>
              </li>
            )}
            {pending.slice(0, LEFT_SHOWN).map((p, i) => {
              const cta = p.printed ? 'Enter answers' : 'Continue';
              return (
                <li key={p.key} className="work-row">
                  <div>
                    <p className="setting-name">{p.name}</p>
                    <p className="caption">{p.printed ? 'Printed, not graded yet' : `${p.kind}, ${p.answered} of ${p.total} answered`}</p>
                  </div>
                  <Link className={i === 0 && !due ? btn.primary : btn.secondary} to={p.to} aria-label={`${cta}: ${p.name}`}>
                    {cta}
                  </Link>
                  {!p.printed && (
                    <div className="kn-progress kn-progress--block">
                      <progress value={p.answered} max={p.total} aria-hidden="true" />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <>
            <p className="muted">No exams or quizzes left midway.</p>
            <div className="row">
              <Link className={btn.secondary} to="/mock">
                Take a mock exam
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
