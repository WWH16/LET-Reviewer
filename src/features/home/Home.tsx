import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useExams } from '../../db/hooks';
import { ResumeRow, useUnfinished } from '../practice/resume';
import { daysBetween } from '../../domain/dates';
import { useStats } from '../progress/useStats';
import { examScore } from '../../domain/scoring';
import { groupQuizzes } from '../../domain/quiz';
import { FirstRun } from './FirstRun';
import { WeekStrip } from './WeekStrip';
import { StreakCard } from './StreakCard';
import { btn } from '../../ui/btn';
import { Icon, type IconName } from '../../ui/Icon';

type Mode = { name: string; line: string; icon: IconName; action: string; to?: string; meta?: string };

/**
 * Study: who is studying and how the week is going in the hero, then every way to study as a grid of cards.
 * Each card says what it does in a line; one with nothing to offer today says so instead of linking.
 */
export function Home() {
  const stats = useStats();
  const exams = useExams();
  const pending = useUnfinished();

  if (!stats || !exams || !pending) return <Page title="Home" titleHidden>{null}</Page>;
  if (!stats.hasQuestions)
    return (
      <Page title="Home">
        <FirstRun />
      </Page>
    );

  const unfinished = pending.length;
  const { days, today, settings, qmap, todayAttempts, todayCorrect } = stats;
  const toExam = settings.examDate ? daysBetween(today, settings.examDate) : null;
  const name = settings.name.trim();

  // Newest first, as useExams orders them.
  const graded = exams.filter((e) => e.status === 'graded');
  const latest = graded[0];
  const quizList = groupQuizzes(qmap.values());
  const quizzes = quizList.length;

  // A new quiz leads: it is how questions come in.
  const modes: Mode[] = [
    { name: 'New quiz', line: 'Pick a subject, ask Claude, then take it.', action: 'Make a quiz', icon: 'lightning', to: '/quizzes/new' },
    {
      name: 'Your quizzes',
      line: quizzes ? 'Retake any of them, by subject.' : 'Quizzes you make show up here.',
      meta: quizzes ? `${quizzes} ${quizzes === 1 ? 'quiz' : 'quizzes'}` : undefined,
      action: 'Open quizzes',
      icon: 'practice',
      to: '/quizzes',
    },
    { name: 'Mock exam', line: 'Timed, and graded only when you submit.', action: 'Set up an exam', icon: 'mock', to: '/mock' },
    {
      name: 'Unfinished',
      line: unfinished ? 'Quizzes and exams you left midway.' : 'Nothing to continue.',
      meta: unfinished ? `${unfinished} to continue` : undefined,
      action: 'See the list',
      icon: 'clock',
      to: unfinished ? '/unfinished' : undefined,
    },
    {
      name: 'Mock results',
      line: latest ? `Latest: ${latest.label}, ${Math.round(examScore(latest, qmap).pct)}%.` : 'Scores from your mock exams show up here.',
      meta: graded.length ? `${graded.length} ${graded.length === 1 ? 'exam' : 'exams'}` : undefined,
      action: 'See results',
      icon: 'stats',
      to: latest ? '/mock/results' : undefined,
    },
  ];

  const hero = (
    <div className="hero-grid">
      <div>
        <p className="kn-eyebrow kn-eyebrow--dot">Licensure Examination for Teachers</p>
        {/* She is greeted as the teacher she is about to be: a Licensed Professional Teacher. */}
        <h2 className="kn-display">
          {name ? `Welcome, ${name}, ` : 'Welcome, '}
          <em>LPT</em>
        </h2>
        <p className="kn-lead">
          {toExam === null ? (
            'Set your exam date to count the days down.'
          ) : toExam > 0 ? (
            `LET in ${toExam} ${toExam === 1 ? 'day' : 'days'}. Then you are an LPT.`
          ) : toExam === 0 ? (
            'The LET is today. Go claim your LPT.'
          ) : (
            'Your exam date has passed.'
          )}
        </p>
        <div className="row hero-actions">
          {/* The one thing most likely next: what she left last, else a new quiz. */}
          {pending[0] ? (
            <Link className={btn.coral} to={pending[0].to}>
              {pending[0].printed ? 'Enter answers' : 'Continue'}
              <span className="sr-only"> {pending[0].name}</span>
            </Link>
          ) : (
            <Link className={btn.coral} to="/quizzes/new">
              Make a quiz
            </Link>
          )}
          {toExam === null || toExam < 0 ? (
            <Link className={btn.inverse} to="/settings/exam" state={{ focus: 's-date' }}>
              {toExam === null ? 'Set exam date' : 'Change exam date'}
            </Link>
          ) : (
            <Link className={btn.inverse} to="/mock">
              Take a mock exam
            </Link>
          )}
        </div>
      </div>
      <WeekStrip days={days} today={today} />
    </div>
  );

  return (
    <Page title="Home" titleHidden wide hero={hero}>
      {pending[0] && (
        <section className="tile" aria-labelledby="resume-title">
          <div className="spread">
            <h2 id="resume-title">Continue where you left off</h2>
            {unfinished > 1 && <Link to="/unfinished">See all {unfinished}</Link>}
          </div>
          <ResumeRow item={pending[0]} />
        </section>
      )}

      <section className="stack" aria-labelledby="modes-title">
        <h2 id="modes-title" className="kn-section__title">
          Ways to study
        </h2>
        <ul className="kn-card-grid list-plain">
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

      {/* Study days: the streak, and the Year and Month views of every day she answered. */}
      <StreakCard days={days} today={today} todayCount={todayAttempts.length} todayCorrect={todayCorrect} />
    </Page>
  );
}
