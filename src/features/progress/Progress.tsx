import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useAnnounce } from '../../ui/Status';
import { LEVEL_WEIGHTS, PARTS, partsFor } from '../../domain/let-config';
import { examScore, pct, recentByArea, weakestSubjects } from '../../domain/scoring';
import { useExams } from '../../db/hooks';
import { useQuizzes } from '../quizzes/useQuizzes';
import { AttemptTable, type AttemptRow } from '../../ui/AttemptTable';
import { useStats } from './useStats';
import { RatingCard } from './RatingCard';
import { btn } from '../../ui/btn';
import { Gauge, scoreTone } from '../../ui/Gauge';
import { Empty } from '../../ui/Empty';
import { loadDemoData } from '../../db/repo';
import { AsyncButton } from '../../ui/AsyncButton';
import { subareaName } from '../../domain/subjects';

const fmt = (p: number | null) => (p === null ? 'No answers' : `${Math.round(p)}%`);

export function Progress() {
  const stats = useStats();
  const exams = useExams();
  const quizData = useQuizzes();
  const announce = useAnnounce();
  if (!stats || !exams || !quizData) return <Page title="Stats">{null}</Page>;
  const { attempts, qmap, settings, rating, parts, days } = stats;

  if (!attempts.length)
    return (
      <Page title="Stats">
        <Empty icon="stats" title="No answers yet" text="Your score, each subject and your weakest subjects show here after your first answers.">
          <Link className={btn.primary} to="/quizzes">
            Take a quiz
          </Link>
          <AsyncButton className={btn.secondary} onClick={async () => announce(`Added ${await loadDemoData()} sample answers`)}>
            Add sample answers
          </AsyncButton>
        </Empty>
      </Page>
    );

  // Subjects over the same recent window as each part's figure, so a part's subjects add up to its figure.
  const recentAttempts = [...recentByArea(attempts, qmap).values()].flat();
  const bySubject = weakestSubjects(recentAttempts, qmap);

  const levelParts = partsFor(settings.level);

  // The ring: accuracy over each part's recent window, all parts together.
  const recent = levelParts.map((a) => parts[a]).filter((v) => v !== undefined);
  const answered = recent.reduce((s, v) => s + v!.total, 0);
  const right = Math.round(recent.reduce((s, v) => s + (v!.pct * v!.total) / 100, 0));

  // Recent activity, as Pocket Prep's Stats keeps its study activity: the latest quiz takes and mocks together.
  const quizName = (id: string) => {
    const z = quizData.quizzes.find((x) => x.id === id);
    return z ? `${subareaName(z.subarea)}, ${z.name}` : 'Removed quiz';
  };
  const recentRows: AttemptRow[] = [
    ...quizData.takes.map((t) => ({
      key: t.id,
      to: `/quizzes/results/${encodeURIComponent(t.id)}`,
      name: quizName(t.quizId),
      note: 'quiz',
      at: t.at,
      correct: t.correct,
      total: t.total,
      pct: t.total ? (t.correct / t.total) * 100 : 0,
    })),
    ...exams
      .filter((e) => e.status === 'graded')
      .map((e) => {
        const sc = examScore(e, qmap);
        return { key: e.id, to: `/mock/${e.id}/results`, name: e.label, note: `mock exam, ${PARTS[e.part].name}`, at: e.submittedAt ?? e.updatedAt, correct: sc.correct, total: sc.total, pct: sc.pct };
      }),
  ]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 5);

  return (
    <Page title="Stats" wide>
      <div className="bento">
        {/* The screen's yellow block: one ring for how often you are right, as on a phone exam-prep app. */}
        <section className="tile tile-inverse stats-hero span-4" aria-label="Your score">
          <Gauge pct={answered ? (right / answered) * 100 : null} label="correct" />
          <div className="stats-side">
            <div>
              <p className="stats-count">
                <span className="num">{right}</span> of <span className="num">{answered}</span> answered correctly
              </p>
              <p className="meta">From your last 150 answers in each part.</p>
            </div>
            <dl className="stat-row">
              <div>
                <dt>Answers</dt>
                <dd className="num">{attempts.length}</dd>
              </div>
              <div>
                <dt>Study days</dt>
                <dd className="num">{days.size}</dd>
              </div>
            </dl>
          </div>
        </section>

        <RatingCard rating={rating} className="span-2" />

        {/* Two tiles that read as one table: each part's figure on the left, every subject behind it on the
            right, weakest first, each row opening that subject's quizzes. Both top-align, so the shorter parts
            tile never carries an empty stretch. */}
        <section className="tile span-3 align-start" aria-labelledby="pr-subjects">
          <h2 id="pr-subjects">By part</h2>
          <ul className="subjects">
            {levelParts.map((a) => {
              const p = parts[a]?.pct ?? null;
              const n = parts[a]?.total ?? 0;
              return (
                <li key={a} className="subject">
                  <div className="subject-head">
                    <span className="subject-name">{PARTS[a].name}</span>
                    <span className={`subject-pct num ${p === null ? '' : scoreTone(p)}`}>{fmt(p)}</span>
                  </div>
                  <span className="meter" aria-hidden="true">
                    <span style={{ width: `${p ?? 0}%` }} />
                  </span>
                  <p className="meta">
                    {Math.round(LEVEL_WEIGHTS[settings.level][a]! * 100)}% of your rating.{' '}
                    {n ? `${Math.round(((p ?? 0) * n) / 100)} of your last ${n} correct.` : 'No answers yet.'}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="tile span-3 align-start" aria-labelledby="pr-weak">
          <h2 id="pr-weak">By subject, weakest first</h2>
          {bySubject.length === 0 ? (
            <p className="muted">Subjects appear here after 3 or more answers each.</p>
          ) : (
            <table className="attempts">
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col" className="num">
                    Answers
                  </th>
                  <th scope="col" className="num">
                    Accuracy
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* Each row opens that subject's quizzes. */}
                {bySubject.map((w) => {
                  const p = pct(w.tally)!;
                  return (
                    <tr key={`${w.area}-${w.subarea}`}>
                      <th scope="row">
                        <Link to={`/quizzes/${w.area}/${w.subarea}`}>{subareaName(w.subarea)}</Link>
                        <span className="meta">{PARTS[w.area].name}</span>
                      </th>
                      <td className="num">{w.tally.total}</td>
                      <td className={`num attempts-pct ${scoreTone(p)}`}>{fmt(p)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {recentRows.length > 0 && (
          <section className="tile" aria-labelledby="pr-recent">
            <div className="spread">
              <h2 id="pr-recent">Recent activity</h2>
              <span className="row">
                {quizData.takes.length > 0 && <Link to="/quizzes/results">All quiz results</Link>}
                {exams.some((e) => e.status === 'graded') && <Link to="/mock/results">All mock results</Link>}
              </span>
            </div>
            <AttemptTable nameHead="Quiz or exam" rows={recentRows} />
          </section>
        )}
      </div>
    </Page>
  );
}
