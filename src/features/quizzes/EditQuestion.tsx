import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Dialog } from '../../ui/Dialog';
import { useAnnounce } from '../../ui/Status';
import { db } from '../../db/db';
import { removeQuestion, restoreQuestions, saveQuestion } from '../../db/repo';
import { PARTS } from '../../domain/let-config';
import { KEYS, type Key, type Question } from '../../domain/types';
import { btn } from '../../ui/btn';
import { Empty } from '../../ui/Empty';
import { Select } from '../../ui/Select';
import { AsyncButton } from '../../ui/AsyncButton';
import { subareaName } from '../../domain/subjects';
import { FieldError, describedBy } from '../../ui/FieldError';
import { clearDraft, readDraft, writeDraft } from '../../db/draft';
import { useLeaveGuard } from '../../ui/LeaveGuard';

const EMPTY_STEM = 'Type the question.';
const emptyChoice = (k: string) => `Type choice ${k}.`;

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
    navigate(-1);
  };
  const cancel = () => {
    clearDraft(DRAFT);
    guard.release();
    navigate(-1);
  };
  const discard = () => {
    clearDraft(DRAFT);
    setQ(saved);
    setErrors({});
    setRestored(false);
  };

  return (
    <Page title="Edit question" form crumbs={[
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

      {/* One column of fields under three headings, in one card, with Save and Cancel pinned while it scrolls. */}
      <form
        className="tile"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h2>Question and choices</h2>
        <div className="kn-field">
          <label htmlFor="eq-stem">Question</label>
          <textarea
            id="eq-stem"
            className="kn-input prose"
            lang={q.lang}
            value={q.stem}
            aria-invalid={!!errors['eq-stem']}
            aria-describedby={describedBy('eq-stem', errors['eq-stem'])}
            onChange={(e) => (set({ stem: e.target.value }), fix('eq-stem'))}
            onBlur={left('eq-stem', q.stem, EMPTY_STEM)}
          />
          <FieldError input="eq-stem" text={errors['eq-stem']} />
        </div>
        {q.choices.map((c, i) => {
          const f = `eq-c${c.key}`;
          return (
            <div className="kn-field" key={c.key}>
              <label htmlFor={f}>Choice {c.key}</label>
              <textarea
                id={f}
                className="kn-input choice-edit"
                rows={1}
                lang={q.lang}
                value={c.text}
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
              <FieldError input={f} text={errors[f]} />
            </div>
          );
        })}

        <h2>Grading</h2>
        <div className="kn-field">
          <label htmlFor="eq-answer">Answer key</label>
          <Select id="eq-answer" value={q.answer ?? 'A'} onChange={(v) => set({ answer: v as Key })}>
            {KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </div>
        <div className="kn-field">
          <label htmlFor="eq-expl">
            Explanation <span className="muted">(optional)</span>
          </label>
          <textarea id="eq-expl" className="kn-input prose" lang={q.lang} value={q.explanation} onChange={(e) => set({ explanation: e.target.value })} />
        </div>

        <h2>Details</h2>
        <div className="kn-field">
          <label htmlFor="eq-lang">Language</label>
          <Select id="eq-lang" value={q.lang} onChange={(v) => set({ lang: v as Question['lang'] })}>
            <option value="en">English</option>
            <option value="fil">Filipino</option>
          </Select>
        </div>

        <div className="row form-actions">
          <button type="submit" className={btn.primary}>
            Save
          </button>
          <button type="button" className={btn.quiet} onClick={cancel}>
            Cancel
          </button>
        </div>
      </form>

      <section className="tile danger-zone" aria-labelledby="eq-h-remove">
        <h2 id="eq-h-remove">Remove question</h2>
        <p className="muted">It comes off this quiz and new mock exams. Your past answers to it still count in Stats.</p>
        <div className="row">
          <button type="button" className={btn.secondary} onClick={() => setConfirm(true)}>
            Remove question
          </button>
        </div>
      </section>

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
