import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { btn } from '../../ui/btn';
import { Icon } from '../../ui/Icon';
import { fmtDate } from '../../domain/dates';
import { subareaName } from '../../domain/subjects';
import { PARTS, PASSING_AVERAGE } from '../../domain/let-config';
import type { Area } from '../../domain/types';
import type { PastTake } from '../../domain/scoring';
import { counts, type Quiz } from '../../domain/quiz';
import { NextSteps, TakeResults } from './TakeResults';
import { ScoreChart } from './ScoreChart';
import { ScoreChips, takePct } from './ScoreChips';
import { count, useQuizzes } from './useQuizzes';

const quizName = (quizzes: Quiz[], id: string) => {
  const z = quizzes.find((x) => x.id === id);
  return z ? `${subareaName(z.subarea)}, ${z.name}` : 'Removed quiz';
};

/** Every quiz take: the latest scores as a chart, then each subject with all its scores and how far it has moved. */
export function QuizHistory() {
  const data = useQuizzes();
  if (!data) return <Page title="Quiz results">{null}</Page>;
  const { takes, quizzes, qmap } = data;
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

  // A take's subject comes from its questions, so a removed quiz still counts under its subject.
  const subjects = new Map<string, { area: Area; subarea: string; takes: PastTake[] }>();
  for (const t of takes) {
    const q = qmap.get(t.attempts[0].questionId);
    if (!q) continue;
    const key = `${q.area}/${q.subarea}`;
    if (!subjects.has(key)) subjects.set(key, { area: q.area, subarea: q.subarea, takes: [] });
    subjects.get(key)!.takes.push(t);
  }
  return (
    <Page title="Quiz results" wide crumbs={[{ to: '/quizzes', label: 'Quizzes' }]}>
      <section className="tile" aria-labelledby="qh-chart">
        <div className="spread">
          <h2 id="qh-chart">Scores over time</h2>
          <span className="caption">The dashed line is {PASSING_AVERAGE}%, the LET passing average.</span>
        </div>
        <ScoreChart takes={takes} name={(t) => quizName(quizzes, t.quizId)} />
      </section>
      <section className="tile" aria-labelledby="qh-list">
        <h2 id="qh-list">By subject</h2>
        <table className="subject-scores">
          <thead>
            <tr>
              <th scope="col">Subject</th>
              <th scope="col">Scores, oldest to newest</th>
              <th scope="col" className="num">
                Change
              </th>
            </tr>
          </thead>
          <tbody>
            {[...subjects].map(([key, s]) => {
              const points = Math.round(takePct(s.takes[0])) - Math.round(takePct(s.takes.at(-1)!));
              return (
                <tr key={key}>
                  <th scope="row">
                    {subareaName(s.subarea)}
                    <span className="caption">
                      {PARTS[s.area].name}, {count(s.takes.length, 'take')}
                    </span>
                  </th>
                  <td>
                    <ScoreChips takes={s.takes} />
                  </td>
                  {/* A rise in green with an arrow up, a fall in red with an arrow down. */}
                  <td className={`num change${s.takes.length < 2 || !points ? '' : points > 0 ? ' is-pass' : ' is-low'}`}>
                    {s.takes.length < 2 ? (
                      '–'
                    ) : (
                      <>
                        {points !== 0 && <Icon name={points > 0 ? 'arrow-up' : 'arrow-down'} />}
                        {points > 0 ? '+' : ''}
                        {points} points
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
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
              missed={items.filter((x) => counts(x.q) && x.chosen !== x.q.answer).length}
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
