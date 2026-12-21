import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Dialog } from '../../ui/Dialog';
import { Empty } from '../../ui/Empty';
import { useAnnounce } from '../../ui/Status';
import { removeQuiz, restoreQuestions, saveSettings } from '../../db/repo';
import { useSettings } from '../../db/hooks';
import { paceMs } from '../../domain/let-config';
import type { Question } from '../../domain/types';
import { btn } from '../../ui/btn';
import type { IconName } from '../../ui/Icon';
import { IconTile, type Tone } from '../../ui/IconTile';
import { count, useQuizzes } from './useQuizzes';
import { AsyncButton } from '../../ui/AsyncButton';
import { subareaName } from '../../domain/subjects';
import { ScoreChips } from './ScoreChips';

type Timer = 'none' | 'pace' | 'other';

/** One quiz: a card to start it, timed or not and checked as she goes or at the end, then its questions, the ones missed most first. */
export function QuizPage() {
  const { id = '' } = useParams();
  const data = useQuizzes();
  const [confirm, setConfirm] = useState(false);
  const [timer, setTimer] = useState<Timer>('none');
  const [minutes, setMinutes] = useState('');
  /** Right and wrong only on the results, as in the LET: a setting, so every way into a quiz keeps it. */
  const atEnd = !!useSettings()?.answersAtEnd;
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
  const back = `/quizzes/${z.area}/${z.subarea}`;
  const takes = data.takes.filter((t) => t.quizId === z.id);
  // The LET's own pace for these questions, rounded up to whole minutes.
  const pace = Math.max(1, Math.ceil(z.questions.reduce((s, q) => s + paceMs(q.area), 0) / 60000));
  const misses = (q: Question) => data.misses.get(q.id) ?? 0;

  const missed = z.questions.filter(misses).sort((a, b) => misses(b) - misses(a));
  const right = z.questions.filter((q) => !misses(q) && data.last.has(q.id));
  const unseen = z.questions.filter((q) => !misses(q) && !data.last.has(q.id));
  const groups: [string, Question[], IconName, Tone][] = [
    ['Missed before', missed, 'cross', 'low'],
    ['Always right', right, 'check', 'pass'],
    ['Not answered yet', unseen, 'not-yet', 'none'],
  ];

  const start = (only?: 'missed') => {
    const min = timer === 'other' ? Math.max(1, Math.round(Number(minutes)) || pace) : pace;
    navigate(`/session?mode=quiz&quiz=${encodeURIComponent(z.id)}${only ? `&only=${only}` : ''}${timer === 'none' ? '' : `&timed=1&min=${min}`}`);
  };

  return (
    <Page title={`${subject}, ${z.name}`} titleHidden wide crumbs={[{ to: '/quizzes', label: 'Quizzes' }, { to: back, label: `${subject} quizzes` }]}>
      <form
        className="tile start-card"
        aria-label="Start"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <div className="stack-sm">
          <div className="tiled">
            <IconTile icon="practice" tone="plum" />
            <div className="stack-sm">
              <p className="kn-eyebrow">{subject}</p>
              <h2>{z.name}</h2>
            </div>
          </div>
          <p className="caption">{count(z.questions.length, 'question')}, shuffled each time.</p>
          {takes.length > 0 && <ScoreChips takes={takes} />}
        </div>
        <div className="stack">
          <div className="row">
            <div className="kn-segmented" role="group" aria-label="Timer">
              {(
                [
                  ['none', 'No timer'],
                  ['pace', count(pace, 'minute')],
                  ['other', 'Other'],
                ] as const
              ).map(([k, text]) => (
                <button key={k} type="button" aria-pressed={timer === k} onClick={() => setTimer(k)}>
                  {text}
                </button>
              ))}
            </div>
            {timer === 'other' && (
              <label className="minutes">
                <input
                  className="kn-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder={String(pace)}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                />
                minutes
              </label>
            )}
          </div>
          <div className="row">
            <div className="kn-segmented" role="group" aria-label="When to check answers">
              {(
                [
                  [false, 'Check each answer'],
                  [true, 'Check at the end'],
                ] as const
              ).map(([end, text]) => (
                <button key={text} type="button" aria-pressed={atEnd === end} onClick={() => saveSettings({ answersAtEnd: end })}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <button type="submit" className={btn.primary}>
              Take quiz
            </button>
            {missed.length > 0 && missed.length < z.questions.length && (
              <button type="button" className={btn.secondary} onClick={() => start('missed')}>
                Only the {missed.length} missed
              </button>
            )}
          </div>
        </div>
      </form>

      {groups.map(
        ([name, qs, icon, tone]) =>
          qs.length > 0 && (
            <section key={name} className="tile" aria-labelledby={`qp-${name[0]}`}>
              <div className="spread">
                <div className="tiled">
                  <IconTile icon={icon} tone={tone} />
                  <h2 id={`qp-${name[0]}`}>{name}</h2>
                </div>
                <span className="caption">{count(qs.length, 'question')}</span>
              </div>
              <ol className="list question-rows">
                {qs.map((q) => (
                  <li key={q.id}>
                    <Link className="clamp-2" to={`/question/${encodeURIComponent(q.id)}`} lang={q.lang}>
                      {q.stem}
                    </Link>
                    {misses(q) > 0 && (
                      <span className="kn-badge">
                        Missed {misses(q) === 1 ? 'once' : misses(q) === 2 ? 'twice' : `${misses(q)} times`}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ),
      )}

      <div className="spread">
        <p className="caption">Open a question to edit or remove it.</p>
        <button type="button" className={btn.quiet} onClick={() => setConfirm(true)}>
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
