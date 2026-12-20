import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useExams } from '../../db/hooks';
import { ResumeRow, useUnfinished, type UnfinishedItem } from '../practice/resume';
import { daysBetween, parseDay } from '../../domain/dates';
import { useStats } from '../progress/useStats';
import { count, subjectStats, useQuizzes } from '../quizzes/useQuizzes';
import { PARTS } from '../../domain/let-config';
import { examScore } from '../../domain/scoring';
import { nextQuiz } from '../../domain/quiz';
import { FirstRun } from './FirstRun';
import { FiveDays } from './FiveDays';
import { btn } from '../../ui/btn';
import { Gauge } from '../../ui/Gauge';
import { Icon, type IconName } from '../../ui/Icon';

type Mode = { name: string; line: string; icon: IconName; action: string; to?: string; meta?: string };

/** Subject cards on Home. The rest are one link away, on Quizzes. */
const SUBJECTS_SHOWN = 6;

/**
 * Where you stand on the first row (days to the LET, the streak, what is left to finish), then a card per
 * subject with the weakest first, then every way to study.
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
  const graded = exams.filter((e) => e.status === 'graded');
  const latest = graded[0];
  const quizzes = quizData.quizzes.length;

  // A new quiz leads: it is how questions come in.
  const modes: Mode[] = [
    { name: 'New quiz', line: 'Pick a subject, ask Claude, then take it.', action: 'Make a quiz', icon: 'lightning', to: '/quizzes/new' },
    {
      name: 'Your quizzes',
      line: quizzes ? 'Retake any of them, by subject.' : 'Quizzes you make show up here.',
      meta: quizzes ? count(quizzes, 'quiz') : undefined,
      action: 'Open quizzes',
      icon: 'practice',
      to: '/quizzes',
    },
    { name: 'Mock exam', line: 'Timed, and graded only when you submit.', action: 'Set up an exam', icon: 'mock', to: '/mock' },
    {
      name: 'Mock results',
      line: latest ? `Latest: ${latest.label}, ${Math.round(examScore(latest, qmap).pct)}%.` : 'Scores from your mock exams show up here.',
      meta: graded.length ? count(graded.length, 'exam') : undefined,
      action: 'See results',
      icon: 'stats',
      to: latest ? '/mock/results' : undefined,
    },
  ];

  return (
    // You are greeted as the teacher you are about to be: a Licensed Professional Teacher.
    <Page title="Home" heading={name ? `Welcome, ${name}, LPT` : 'Welcome, LPT'} wide>
      <div className="home-top">
        <Countdown examDate={settings.examDate} today={today} />
        <FiveDays days={days} today={today} />
        <LeftToFinish pending={pending} />
      </div>

      {subjects.length > 0 && (
        <section className="stack" aria-labelledby="subjects-title">
          <div className="spread">
            <h2 id="subjects-title" className="kn-section__title">
              By subject
            </h2>
            {subjects.length > SUBJECTS_SHOWN && <Link to="/quizzes">See all {subjects.length}</Link>}
          </div>
          <ul className="kn-card-grid list-plain">
            {subjects.slice(0, SUBJECTS_SHOWN).map((s) => (
              <li key={`${s.area}-${s.id}`}>
                <div className="kn-card subject-card">
                  <div>
                    <h3 className="kn-card__title">
                      <Link to={`/quizzes/${s.area}/${s.id}`}>{s.name}</Link>
                    </h3>
                    <p className="kn-card__text">
                      {PARTS[s.area].name} · {count(s.quizzes.length, 'quiz')}
                    </p>
                  </div>
                  <Gauge small pct={s.acc.pct} label={s.acc.pct === null ? 'Not taken yet' : 'correct'} />
                  <Link
                    className={btn.secondary}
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

      <section className="stack" aria-labelledby="modes-title">
        <h2 id="modes-title" className="kn-section__title">
          Ways to study
        </h2>
        <ul className="kn-card-grid modes list-plain">
          {modes.map((m, i) => {
            const body = (
              <>
                <span className="kn-card__head">
                  <span className={`kn-icon-tile ${['', 'kn-icon-tile--plum', 'kn-icon-tile--olive'][i % 3]}`}>
                    <Icon name={m.icon} />
                  </span>
                  {m.meta && <span className="kn-card__meta">{m.meta}</span>}
                </span>
                <span className="kn-card__title">{m.name}</span>
                <span className="kn-card__text">{m.line}</span>
                {m.to && (
                  <span className="kn-btn kn-btn--link kn-card__action" aria-hidden="true">
                    {m.action} <Icon name="caret" />
                  </span>
                )}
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
    </Page>
  );
}

/** Days until the exam date, on the one dark card. With no date, or one gone by, it asks for the date. */
function Countdown({ examDate, today }: { examDate: string | null; today: string }) {
  const left = examDate ? daysBetween(today, examDate) : null;
  const ahead = left !== null && left >= 0;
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

/** Exams and quizzes left midway: how many of each, and the latest one ready to continue. */
function LeftToFinish({ pending }: { pending: UnfinishedItem[] }) {
  const mocks = pending.filter((p) => p.kind === 'Mock exam').length;
  const quizzes = pending.length - mocks;
  const kinds = [mocks && count(mocks, 'mock exam'), quizzes && count(quizzes, 'quiz')].filter(Boolean).join(', ');
  return (
    <section className="tile home-left" aria-labelledby="left-title">
      <div className="spread">
        <h2 id="left-title">Left to finish</h2>
        {pending.length > 1 && <Link to="/unfinished">See all {pending.length}</Link>}
      </div>
      {pending.length ? (
        <>
          <p className="muted">{kinds}</p>
          <ResumeRow item={pending[0]} primary />
        </>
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
    </section>
  );
}
