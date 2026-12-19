import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Dialog } from '../../ui/Dialog';
import { Empty } from '../../ui/Empty';
import { useAnnounce } from '../../ui/Status';
import { removeQuiz, restoreQuestions } from '../../db/repo';
import { paceMs } from '../../domain/let-config';
import { btn } from '../../ui/btn';
import { accuracy, count, useQuizzes } from './useQuizzes';
import { fmtDate } from '../../domain/dates';
import { AsyncButton } from '../../ui/AsyncButton';
import { subareaName } from '../../domain/subjects';
import { TakeList } from './QuizHistory';

/** One quiz: take it, timed or not, fix a question, or remove the whole quiz. */
export function QuizPage() {
  const { id = '' } = useParams();
  const data = useQuizzes();
  const [confirm, setConfirm] = useState(false);
  const [minutes, setMinutes] = useState('');
  const navigate = useNavigate();
  const announce = useAnnounce();
  if (!data) return <Page title="Quiz">{null}</Page>;

  const z = data.quizzes.find((x) => x.id === id);
  if (!z)
    return (
      <Page title="Quiz not found" crumbs={[{ to: '/quizzes', label: 'Quizzes' }]}>
        <Empty icon="practice" title="This quiz is not on this device" text="It may have been removed.">
          <Link className={btn.primary} to="/quizzes">
            Back to Quizzes
          </Link>
        </Empty>
      </Page>
    );

  const subject = subareaName(z.subarea);
  const take = `/session?mode=quiz&quiz=${encodeURIComponent(z.id)}`;
  // The default time for these questions, rounded up to whole minutes.
  const pace = Math.max(1, Math.ceil(z.questions.reduce((s, q) => s + paceMs(q.area), 0) / 60000));
  const back = `/quizzes/${z.area}/${z.subarea}`;
  const takes = data.takes.filter((t) => t.quizId === z.id);

  const ids = z.questions.map((q) => q.id);
  const acc = accuracy(ids, data.last);

  return (
    <Page title={`${subject}, ${z.name}`} wide crumbs={[{ to: '/quizzes', label: 'Quizzes' }, { to: back, label: `${subject} quizzes` }]}>
      {/* One strip, as on the subject page: the quiz's figures, then Take and the timed take at its end. */}
      <section className="tile summary-strip" aria-labelledby="qp-sum">
        <div className="stack-sm">
          <h2 id="qp-sum" className="label">
            Made {fmtDate(z.createdAt)}
          </h2>
          <dl className="stat-row">
            <div>
              <dt>Questions</dt>
              <dd className="num">{ids.length}</dd>
            </div>
            <div>
              <dt>Takes</dt>
              <dd className="num">{takes.length}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd className="num">{acc.pct === null ? 'None yet' : `${Math.round(acc.pct)}%`}</dd>
            </div>
          </dl>
          <p className="caption">Every take shuffles the questions and their choices.</p>
        </div>
        <div className="stack-sm summary-actions">
          <Link className={btn.primary} to={take}>
            Take quiz
          </Link>
          {/* A timed take: she sets the minutes; blank takes the default time for these questions. */}
          <form
            className="kn-field"
            // The app says what is wrong under the field, not the browser in a bubble.
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const min = Math.max(1, Math.round(Number(minutes)) || pace);
              navigate(`${take}&timed=1&min=${min}`);
            }}
          >
            <label htmlFor="qp-min">Minutes for a timed take</label>
            <div className="row timed-take">
              <input
                className="kn-input"
                id="qp-min"
                type="number"
                inputMode="numeric"
                min={1}
                placeholder={String(pace)}
                aria-describedby="qp-min-help"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
              <button type="submit" className={btn.secondary}>
                Take with timer
              </button>
            </div>
            <span id="qp-min-help" className="kn-hint">
              Leave it blank for {pace} minutes.
            </span>
          </form>
        </div>
      </section>

      {/* Past takes come first on phones, above the long list of questions; wide screens set them beside it. */}
      <div className="bento">
        {takes.length > 0 && (
          <section className="tile span-2 align-start quiz-takes" aria-labelledby="qp-takes">
            <div className="spread">
              <h2 id="qp-takes">Past takes</h2>
              <Link to="/quizzes/results">All results</Link>
            </div>
            <TakeList takes={takes} quizzes={data.quizzes} />
          </section>
        )}
        <section className={`tile align-start ${takes.length ? 'span-4' : ''}`} aria-labelledby="qp-list">
          <div className="spread">
            <h2 id="qp-list">Questions</h2>
            <span className="caption">Open one to edit or remove it.</span>
          </div>
          <table className="attempts questions-table">
            <thead>
              <tr>
                <th scope="col" className="num">
                  #
                </th>
                <th scope="col">Question</th>
              </tr>
            </thead>
            <tbody>
              {z.questions.map((q, i) => (
                <tr key={q.id}>
                  <td className="num caption">{i + 1}</td>
                  <th scope="row">
                    <Link className="clamp-2" to={`/question/${encodeURIComponent(q.id)}`} lang={q.lang}>
                      {q.stem}
                    </Link>
                  </th>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

      </div>

      <div>
        <button type="button" className={btn.secondary} onClick={() => setConfirm(true)}>
          Remove quiz
        </button>
      </div>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title={`Remove ${subject}, ${z.name}?`}>
        <p>Its {count(z.questions.length, 'question')} come off your quizzes and new mock exams. Your past answers still count in Stats.</p>
        <div className="row">
          <button type="button" className={btn.secondary} data-autofocus onClick={() => setConfirm(false)}>
            Keep it
          </button>
          <AsyncButton
            className={btn.primary}
            onClick={async () => {
              const ids = await removeQuiz(z.id);
              announce('Quiz removed', () => restoreQuestions(ids));
              navigate(back);
            }}
          >
            Remove quiz
          </AsyncButton>
        </div>
      </Dialog>
    </Page>
  );
}
