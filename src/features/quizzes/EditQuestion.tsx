import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Dialog } from '../../ui/Dialog';
import { focusHeading } from '../../ui/focus';
import { useAnnounce } from '../../ui/Status';
import { db } from '../../db/db';
import { removeQuestion, restoreQuestions, saveQuestion } from '../../db/repo';
import { PARTS } from '../../domain/let-config';
import type { Question } from '../../domain/types';
import { btn } from '../../ui/btn';
import { Empty } from '../../ui/Empty';
import { Icon } from '../../ui/Icon';
import { Select } from '../../ui/Select';
import { AsyncButton } from '../../ui/AsyncButton';
import { subareaName } from '../../domain/subjects';
import { FieldError, describedBy } from '../../ui/FieldError';
import { clearDraft, readDraft, writeDraft } from '../../db/draft';
import { useLeaveGuard } from '../../ui/LeaveGuard';

const EMPTY_STEM = 'Type the question.';
const emptyChoice = (k: string) => `Type choice ${k}.`;

/**
 * A question edited in place: it looks as it does in a quiz, every text can be typed over, and the circle beside
 * a choice makes it the answer. The explanation sits beside it, so on a laptop the whole form fits one screen.
 */
export function EditQuestion() {
  const { id = '' } = useParams();
  const [q, setQ] = useState<Question | null | undefined>(undefined);
  /** The question as saved, to tell her edits from it. */
  const [saved, setSaved] = useState<Question | null>(null);
  const [restored, setRestored] = useState(false);
  const [confirm, setConfirm] = useState(false);
  /** Field id to its error; a field's error shows once she leaves it empty or presses Save. */
  const [errors, setErrors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const opened = useLocation().key;
  const announce = useAnnounce();
  const DRAFT = `question:${id}`;

  useEffect(() => {
    db.questions.get(id).then((x) => {
      const found = x && !x.deleted ? x : null;
      const draft = found && readDraft<Question>(`question:${id}`);
      setSaved(found);
      setQ(draft ?? found);
      setRestored(!!draft);
    });
  }, [id]);

  const dirty = !!q && !!saved && JSON.stringify(q) !== JSON.stringify(saved);
  const guard = useLeaveGuard(dirty, 'Edit question');
  useEffect(() => {
    // Not before the question has loaded: the draft is still to be read then.
    if (!q || !saved) return;
    if (dirty) writeDraft(DRAFT, q);
    else clearDraft(DRAFT);
  }, [dirty, q, saved, DRAFT]);

  if (q === undefined) return <Page title="Edit question">{null}</Page>;
  if (q === null)
    return (
      <Page title="Question not found">
        <Empty icon="study" title="This question is not on this device" text="It may have been removed with its quiz.">
          <Link className={btn.primary} to="/quizzes">
            Back to Quizzes
          </Link>
        </Empty>
      </Page>
    );

  const set = (patch: Partial<Question>) => setQ({ ...q, ...patch });
  const quiz = `/quiz/${encodeURIComponent(q.quizId)}`;
  const fix = (field: string) => errors[field] && setErrors(({ [field]: _, ...rest }) => rest);
  const left = (field: string, value: string, message: string) => () => {
    if (!value.trim()) setErrors((all) => ({ ...all, [field]: message }));
  };

  /** Back to the list she came from, or to the quiz in a tab that opened on this question. */
  const goBack = () => (opened === 'default' ? navigate(quiz) : navigate(-1));
  const save = async () => {
    const found: Record<string, string> = {};
    if (!q.stem.trim()) found['eq-stem'] = EMPTY_STEM;
    for (const c of q.choices) if (!c.text.trim()) found[`eq-c${c.key}`] = emptyChoice(c.key);
    const first = Object.keys(found)[0];
    if (first) {
      setErrors(found);
      document.getElementById(first)?.focus();
      return;
    }
    await saveQuestion(q);
    clearDraft(DRAFT);
    guard.release();
    announce('Question saved');
    goBack();
  };
  const cancel = () => {
    clearDraft(DRAFT);
    guard.release();
    goBack();
  };
  const discard = () => {
    clearDraft(DRAFT);
    setQ(saved);
    setErrors({});
    setRestored(false);
    focusHeading();
  };

  return (
    <Page title="Edit question" wide crumbs={[
        { to: '/quizzes', label: 'Quizzes' },
        { to: `/quizzes/${q.area}/${q.subarea}`, label: `${subareaName(q.subarea)} quizzes` },
        { to: quiz, label: 'Quiz' },
      ]}>
      <p className="muted">
        {PARTS[q.area].name}, {subareaName(q.subarea)}
      </p>

      {restored && (
        <p className="kn-notice">
          Your unsaved edits are back as you left them.{' '}
          <button type="button" className="kn-text-button" onClick={discard}>
            Discard edits
          </button>
        </p>
      )}

      <form
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="edit-layout">
          <section className="kn-game-round stack" aria-label="Question and choices">
            <div className="kn-field">
              <label htmlFor="eq-stem" className="sr-only">
                Question
              </label>
              <textarea
                id="eq-stem"
                className="kn-input edit-text edit-stem"
                rows={2}
                lang={q.lang}
                value={q.stem}
                aria-invalid={!!errors['eq-stem']}
                aria-describedby={describedBy('eq-stem', errors['eq-stem'])}
                onChange={(e) => (set({ stem: e.target.value }), fix('eq-stem'))}
                onBlur={left('eq-stem', q.stem, EMPTY_STEM)}
              />
              <FieldError input="eq-stem" text={errors['eq-stem']} />
            </div>
            <fieldset className="stack-sm">
              <legend className="caption">Tap a circle to set the answer.</legend>
              {q.choices.map((c, i) => {
                const f = `eq-c${c.key}`;
                const answer = q.answer === c.key;
                return (
                  <div key={c.key} className="kn-field">
                    <div className="kn-answer edit-choice" data-outcome={answer ? 'correct' : undefined}>
                      <label className="edit-pick">
                        <input type="radio" name="eq-answer" checked={answer} onChange={() => set({ answer: c.key })} />
                        <span className="kn-answer__radio" aria-hidden="true" />
                        <span className="answer-key">
                          {c.key}
                          <span className="sr-only"> is the answer</span>
                        </span>
                      </label>
                      <textarea
                        id={f}
                        className="kn-input edit-text"
                        rows={1}
                        lang={q.lang}
                        value={c.text}
                        aria-label={`Choice ${c.key}`}
                        aria-invalid={!!errors[f]}
                        aria-describedby={describedBy(f, errors[f])}
                        onChange={(e) => (set({ choices: q.choices.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) }), fix(f))}
                        onBlur={left(f, c.text, emptyChoice(c.key))}
                        onKeyDown={(e) => {
                          // A choice is one line of text: Enter still saves, as it did when this was a text input.
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            e.currentTarget.form?.requestSubmit();
                          }
                        }}
                      />
                      {answer && (
                        <span className="answer-note is-pass">
                          <Icon name="check" /> Answer
                        </span>
                      )}
                    </div>
                    <FieldError input={f} text={errors[f]} />
                  </div>
                );
              })}
            </fieldset>
          </section>

          <section className="tile" aria-label="Explanation and language">
            <div className="kn-field edit-why">
              <label htmlFor="eq-expl">Explanation (optional)</label>
              <textarea id="eq-expl" className="kn-input" lang={q.lang} value={q.explanation} onChange={(e) => set({ explanation: e.target.value })} />
            </div>
            <div className="kn-field">
              <label htmlFor="eq-lang">Language</label>
              <Select id="eq-lang" value={q.lang} onChange={(v) => set({ lang: v as Question['lang'] })}>
                <option value="en">English</option>
                <option value="fil">Filipino</option>
              </Select>
            </div>
          </section>
        </div>

        <div className="spread">
          <div className="row">
            <button type="submit" className={btn.primary}>
              Save
            </button>
            <button type="button" className={btn.quiet} onClick={cancel}>
              Cancel
            </button>
          </div>
          <button type="button" className={btn.quiet} onClick={() => setConfirm(true)}>
            Remove question
          </button>
        </div>
      </form>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Remove this question?">
        {/* The question has no name: its first two lines name it. */}
        <p className="clamp-2" lang={q.lang}>
          <q>{q.stem}</q>
        </p>
        <p>It comes off this quiz and new mock exams. Your past answers to it still count in Stats.</p>
        <div className="row">
          <button type="button" className={btn.secondary} data-autofocus onClick={() => setConfirm(false)}>
            Keep it
          </button>
          <AsyncButton
            className={btn.primary}
            onClick={async () => {
              await removeQuestion(q.id);
              clearDraft(DRAFT);
              guard.release();
              announce('Question removed', () => restoreQuestions([q.id]));
              navigate(quiz);
            }}
          >
            Remove question
          </AsyncButton>
        </div>
      </Dialog>
      {guard.dialog}
    </Page>
  );
}
