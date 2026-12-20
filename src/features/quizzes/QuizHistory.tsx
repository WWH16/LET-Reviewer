import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { AttemptHistory, AttemptTable } from '../../ui/AttemptTable';
import { btn } from '../../ui/btn';
import { fmtDate } from '../../domain/dates';
import { subareaName } from '../../domain/subjects';
import { PARTS } from '../../domain/let-config';
import type { PastTake } from '../../domain/scoring';
import type { Quiz } from '../../domain/quiz';
import { NextSteps, TakeResults } from './TakeResults';
import { useQuizzes } from './useQuizzes';

const pct = (t: PastTake) => (t.total ? (t.correct / t.total) * 100 : 0);
const quizName = (quizzes: Quiz[], id: string) => {
  const z = quizzes.find((x) => x.id === id);
  return z ? `${subareaName(z.subarea)}, ${z.name}` : 'Removed quiz';
};

/** Past takes as an attempts table, each opening that take's results. `showQuiz` names the quiz on each row. */
const takeRows = (takes: PastTake[], quizzes: Quiz[], showQuiz?: boolean) =>
  takes.map((t, i) => ({
    key: t.id,
    group: quizzes.find((z) => z.id === t.quizId)?.area,
    to: `/quizzes/results/${encodeURIComponent(t.id)}`,
    name: showQuiz ? quizName(quizzes, t.quizId) : `Take ${takes.length - i}`,
    at: t.at,
    correct: t.correct,
    total: t.total,
    pct: pct(t),
  }));

export function TakeList({ takes, quizzes, showQuiz }: { takes: PastTake[]; quizzes: Quiz[]; showQuiz?: boolean }) {
  return <AttemptTable nameHead={showQuiz ? 'Quiz' : 'Take'} rows={takeRows(takes, quizzes, showQuiz)} />;
}

/** Every quiz take, newest first, with the totals across them. */
export function QuizHistory() {
  const data = useQuizzes();
  if (!data) return <Page title="Quiz results">{null}</Page>;
  const { takes, quizzes } = data;
  if (!takes.length)
    return (
      <Page title="Quiz results" crumbs={[{ to: '/quizzes', label: 'Quizzes' }]}>
        <Empty icon="practice" title="No quiz takes yet" text="Each quiz you finish or end shows here with its score.">
          <Link className={btn.primary} to="/quizzes">
            Pick a quiz
          </Link>
        </Empty>
      </Page>
    );

  const avg = takes.reduce((s, t) => s + pct(t), 0) / takes.length;
  return (
    <Page title="Quiz results" wide crumbs={[{ to: '/quizzes', label: 'Quizzes' }]}>
      <div className="bento">
        <section className="tile" aria-label="All quiz takes">
          <dl className="stat-row">
            <div>
              <dt>Takes</dt>
              <dd className="num">{takes.length}</dd>
            </div>
            <div>
              <dt>Average</dt>
              <dd className="num">{Math.round(avg)}%</dd>
            </div>
            <div>
              <dt>Best</dt>
              <dd className="num">{Math.round(Math.max(...takes.map(pct)))}%</dd>
            </div>
          </dl>
        </section>
        <section className="tile" aria-labelledby="qh-list">
          <h2 id="qh-list">Every take, newest first</h2>
          <AttemptHistory
            nameHead="Quiz"
            rows={takeRows(takes, quizzes, true)}
            filter={{
              label: 'Part',
              all: 'All parts',
              groups: [...new Set(quizzes.filter((z) => takes.some((t) => t.quizId === z.id)).map((z) => z.area))].map((a) => [a, PARTS[a].name]),
            }}
          />
        </section>
      </div>
    </Page>
  );
}

/** One past take's results, read back from its answers. Choices show in their original order. */
export function PastTakeResults() {
  const { takeId = '' } = useParams();
  const navigate = useNavigate();
  const data = useQuizzes();
  if (!data) return <Page title="Quiz results">{null}</Page>;
  const t = data.takes.find((x) => x.id === takeId);
  const crumbs = [
    { to: '/quizzes', label: 'Quizzes' },
    { to: '/quizzes/results', label: 'Quiz results' },
  ];
  if (!t)
    return (
      <Page title="Take not found" crumbs={crumbs}>
        <Empty icon="practice" title="This take is not on this device" text="Its answers may not have synced yet.">
          <Link className={btn.primary} to="/quizzes/results">
            All quiz results
          </Link>
        </Empty>
      </Page>
    );

  // The answers in the order given. Choices show in their original order: a take's shuffle is not kept.
  const items = [...t.attempts]
    .sort((a, b) => (a.at < b.at ? -1 : 1))
    .flatMap((a) => {
      const q = data.qmap.get(a.questionId);
      return q && q.answer !== null ? [{ q, chosen: a.chosen }] : [];
    });
  const quiz = data.quizzes.find((z) => z.id === t.quizId);
  const take = `/session?mode=quiz&quiz=${encodeURIComponent(t.quizId)}`;
  return (
    <Page title={quizName(data.quizzes, t.quizId)} wide crumbs={crumbs}>
      <p className="caption">Taken {fmtDate(t.at)}</p>
      <TakeResults
        items={items}
        timeMs={t.attempts.reduce((s, a) => s + (a.ms ?? 0), 0)}
        actions={
          quiz ? (
            <NextSteps
              retake={() => navigate(take)}
              practice={() => navigate(`${take}&only=${encodeURIComponent(t.id)}`)}
              missed={t.total - t.correct}
              area={quiz.area}
              subarea={quiz.subarea}
            />
          ) : (
            <p>This quiz was removed.</p>
          )
        }
      />
    </Page>
  );
}
