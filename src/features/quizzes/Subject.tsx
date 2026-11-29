import { Link, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { scoreTone } from '../../ui/Gauge';
import { useSettings } from '../../db/hooks';
import { PARTS } from '../../domain/let-config';
import type { Area } from '../../domain/types';
import { btn } from '../../ui/btn';
import { accuracy, count, useQuizzes } from './useQuizzes';
import { fmtDate } from '../../domain/dates';
import { subareaName } from '../../domain/subjects';

/**
 * One subject's quizzes: a strip with the subject's figures and New quiz, then every quiz newest first as a
 * table (its size and date, the last take's score, Take), the way the result histories list attempts.
 */
export function Subject() {
  const { area = '', sub = '' } = useParams();
  const data = useQuizzes();
  const settings = useSettings();
  const part = PARTS[area as Area];
  const title = part ? `${subareaName(sub)} quizzes` : 'Quizzes';
  if (!data || !settings) return <Page title={title}>{null}</Page>;

  const mine = data.quizzes.filter((z) => z.area === area && z.subarea === sub).reverse();
  const newLink = `/quizzes/new?area=${area}&sub=${sub}`;
  const partLine = `${part?.name ?? ''}${area === 'Major' && settings.major ? `: ${settings.major}` : ''}`;

  if (!mine.length)
    return (
      <Page title={title} crumbs={[{ to: '/quizzes', label: 'Quizzes' }]}>
        <Empty icon="practice" title={`No ${subareaName(sub)} quizzes yet`} text="Make one: the app writes the prompt, Claude writes the questions.">
          <Link className={btn.primary} to={newLink}>
            Make the first quiz
          </Link>
        </Empty>
      </Page>
    );

  // The subject's standing: each question's latest answer, across all its quizzes.
  const ids = mine.flatMap((z) => z.questions.map((q) => q.id));
  const acc = accuracy(ids, data.last);

  return (
    <Page title={title} wide crumbs={[{ to: '/quizzes', label: 'Quizzes' }]}>
      <section className="tile tile-inverse summary-strip" aria-labelledby="sb-sum">
        <div className="stack-sm">
          <h2 id="sb-sum" className="label">
            {partLine}
          </h2>
          <dl className="stat-row">
            <div>
              <dt>Quizzes</dt>
              <dd className="num">{mine.length}</dd>
            </div>
            <div>
              <dt>Questions</dt>
              <dd className="num">{ids.length}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd className="num">{acc.pct === null ? 'None yet' : `${Math.round(acc.pct)}%`}</dd>
            </div>
          </dl>
        </div>
        <div className="row summary-actions">
          <Link className={btn.primary} to={newLink}>
            New quiz
          </Link>
        </div>
      </section>

      <section className="tile" aria-labelledby="sb-quizzes">
        <h2 id="sb-quizzes">Every quiz, newest first</h2>
        <table className="attempts">
          <thead>
            <tr>
              <th scope="col">Quiz</th>
              <th scope="col" className="num">
                Last take
              </th>
              <th scope="col" className="num">
                Score
              </th>
              <th scope="col" className="num">
                <span className="sr-only">Take</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {mine.map((z) => {
              // Takes come newest first, so the first one for this quiz is its latest.
              const last = data.takes.find((t) => t.quizId === z.id);
              const pct = last && last.total ? (last.correct / last.total) * 100 : null;
              return (
                <tr key={z.id}>
                  {/* The name opens the quiz (its questions, past takes, a timed take, removal); Take starts it. */}
                  <th scope="row">
                    <Link to={`/quiz/${encodeURIComponent(z.id)}`}>{z.name}</Link>
                    <span className="meta">
                      {count(z.questions.length, 'question')}, made {fmtDate(z.createdAt)}
                    </span>
                  </th>
                  <td className="num">{last ? `${last.correct} / ${last.total}` : <span className="meta">Not taken</span>}</td>
                  <td className={`num attempts-pct ${pct === null ? '' : scoreTone(pct)}`}>{pct === null ? '' : `${Math.round(pct)}%`}</td>
                  <td className="num">
                    <Link className={btn.secondary} to={`/session?mode=quiz&quiz=${encodeURIComponent(z.id)}`} aria-label={`Take ${z.name}`}>
                      Take
                    </Link>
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
