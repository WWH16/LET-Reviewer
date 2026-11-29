import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Dialog } from '../../ui/Dialog';
import { Empty } from '../../ui/Empty';
import { useAnnounce } from '../../ui/Status';
import { removeQuiz, restoreQuestions } from '../../db/repo';
import { paceMs } from '../../domain/let-config';
import { btn } from '../../ui/btn';
import { count, lastLine, useQuizzes } from './useQuizzes';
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
  // The real LET pace for these questions, rounded up to whole minutes.
  const pace = Math.max(1, Math.ceil(z.questions.reduce((s, q) => s + paceMs(q.area), 0) / 60000));
  const back = `/quizzes/${z.area}/${z.subarea}`;
  const takes = data.takes.filter((t) => t.quizId === z.id);

  return (
    <Page title={`${subject}, ${z.name}`} crumbs={[{ to: '/quizzes', label: 'Quizzes' }, { to: back, label: `${subject} quizzes` }]}>
      <p className="muted">
        {count(z.questions.length, 'question')}, made {fmtDate(z.createdAt)}. {lastLine(z.questions.map((q) => q.id), data.last)}.
      </p>
      <div className="row">
        <Link className={btn.primary} to={take}>
          Take quiz
        </Link>
      </div>
      {/* A timed take: she sets the minutes; the field starts at the real LET pace for these questions. */}
      <form
        className="row timed-take"
        onSubmit={(e) => {
          e.preventDefault();
          const min = Math.max(1, Math.round(Number(minutes)) || pace);
          navigate(`${take}&timed=1&min=${min}`);
        }}
      >
        <div className="field">
          <label htmlFor="qp-min">Minutes for a timed quiz</label>
          <input id="qp-min" type="number" inputMode="numeric" min={1} placeholder={String(pace)} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
        <button type="submit" className={btn.secondary}>
          Take with timer
        </button>
      </form>
      <p className="meta">Every take shuffles the questions and their choices. Blank minutes use the real LET pace, {pace} for this quiz.</p>

      {takes.length > 0 && (
        <section className="stack-sm" aria-labelledby="qp-takes">
          <h2 id="qp-takes">Past takes</h2>
          <TakeList takes={takes} quizzes={data.quizzes} />
        </section>
      )}

      <section className="stack-sm" aria-labelledby="qp-list">
        <h2 id="qp-list">Questions</h2>
        <p className="meta">Open one to edit or remove it.</p>
        <ul className="list">
          {z.questions.map((q, i) => (
            <li key={q.id}>
              <Link className="list-link review-row" to={`/question/${encodeURIComponent(q.id)}`}>
                <span className="num meta">{i + 1}</span>
                <span className="meta">Answer {q.answer}</span>
                <span className="clamp-2" lang={q.lang}>
                  {q.stem}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div>
        <button type="button" className={btn.secondary} onClick={() => setConfirm(true)}>
          Remove quiz
        </button>
      </div>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title={`Remove ${subject}, ${z.name}?`}>
        <p>Its {count(z.questions.length, 'question')} come off your quizzes and new mock exams. Your past answers still count in Stats.</p>
        <div className="row">
          <button type="button" className={btn.primary} data-autofocus onClick={() => setConfirm(false)}>
            Keep it
          </button>
          <AsyncButton
            className={btn.secondary}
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
