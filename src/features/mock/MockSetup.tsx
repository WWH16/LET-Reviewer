import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useExams, useQuestionMap, useSettings } from '../../db/hooks';
import { saveExam } from '../../db/repo';
import { PARTS, partsFor, timeLimit } from '../../domain/let-config';
import { drawMock, quotas } from '../../domain/examDraw';
import { counts } from '../../domain/quiz';
import { subjectsOf, subareaName } from '../../domain/subjects';
import type { Area, MockExam, PaperSize } from '../../domain/types';
import { examLink, newExam } from './newExam';
import { btn } from '../../ui/btn';
import { Select } from '../../ui/Select';
import { AttemptTable } from '../../ui/AttemptTable';
import { ResumeRow, useUnfinished } from '../practice/resume';
import { examScore } from '../../domain/scoring';
import { Empty } from '../../ui/Empty';
import { readDraft, writeDraft } from '../../db/draft';

type Length = 'full' | 'half' | 'short';
const SHORT = 25;

const lengthOf = (area: Area, l: Length) => (l === 'full' ? PARTS[area].items : l === 'half' ? Math.round(PARTS[area].items / 2) : SHORT);

/** Her last setup, kept on this device, so the next exam starts from it. */
type Setup = { form: 'digital' | 'printed'; part: Area | null; subjects: string[] | null; length: Length; minutes: string; paper: NonNullable<MockExam['paper']> };
const DRAFT = 'mock-setup';

export function MockSetup() {
  const qmap = useQuestionMap();
  const exams = useExams();
  const settings = useSettings();
  const unfinished = useUnfinished();
  const [last] = useState(() => readDraft<Setup>(DRAFT));
  const [form, setForm] = useState<'digital' | 'printed'>(last?.form ?? 'digital');
  const [picked, setPart] = useState<Area | null>(last?.part ?? null);
  // Null until she changes them: then every subject with questions is in.
  const [pickedSubjects, setSubjects] = useState<string[] | null>(last?.subjects ?? null);
  const [length, setLength] = useState<Length>(last?.length ?? 'short');
  // Minutes she sets for this mock, as typed. Empty follows the default time for its length.
  const [minutes, setMinutes] = useState(last?.minutes ?? '');
  const [paper, setPaper] = useState<NonNullable<MockExam['paper']>>(last?.paper ?? { size: 'folio', columns: 2, large: false, answerKey: true });
  const navigate = useNavigate();
  useEffect(() => writeDraft(DRAFT, { form, part: picked, subjects: pickedSubjects, length, minutes, paper } satisfies Setup), [form, picked, pickedSubjects, length, minutes, paper]);

  if (!qmap || !exams || !settings || !unfinished) return <Page title="Mock exams">{null}</Page>;

  // No questions anywhere yet: nothing to draw an exam from, so the first step is a quiz.
  if (![...qmap.values()].some(counts))
    return (
      <Page title="Mock exams">
        <Empty icon="mock" title="Mock exams come from your quizzes" text="Make a quiz first. A mock exam draws its items from your quiz questions, as the LET mixes its subjects.">
          <Link className={btn.primary} to="/quizzes/new">
            Make a quiz
          </Link>
        </Empty>
      </Page>
    );

  const part = picked && partsFor(settings.level).includes(picked) ? picked : partsFor(settings.level)[0];
  const pool = [...qmap.values()].filter((q) => counts(q) && q.area === part);
  const have = new Map<string, number>();
  for (const q of pool) have.set(q.subarea, (have.get(q.subarea) ?? 0) + 1);
  const all = subjectsOf(part, settings.subjects, pool);
  const subjects = pickedSubjects ?? all.filter((s) => have.has(s.id)).map((s) => s.id);
  const n = lengthOf(part, length);
  const need = quotas(subjects.length, n);
  const short = subjects.map((id, i) => ({ id, have: have.get(id) ?? 0, need: need[i] })).filter((x) => x.have < x.need);
  const ready = subjects.length > 0 && short.length === 0;
  const defaultLimit = timeLimit(part, 'real', n);
  // 0 turns the timer off; a blank field takes the default.
  const typed = minutes.trim() === '' ? null : Math.max(0, Math.round(Number(minutes)) || 0);
  const limit = typed === null ? defaultLimit : typed === 0 ? null : typed;
  // Kept in the part's own order, so the list and the draw read the same way.
  const toggle = (id: string) =>
    setSubjects(all.map((s) => s.id).filter((x) => (x === id ? !subjects.includes(id) : subjects.includes(x))));

  const start = async () => {
    const used = new Set(exams.flatMap((e) => e.itemIds));
    const itemIds = drawMock(pool, subjects, n, used);
    const exam = newExam({ part, form, itemIds, qmap, subjects, paper, settings, labels: exams.map((e) => e.label), timeLimitMin: limit });
    await saveExam(exam);
    navigate(examLink(exam));
  };

  const open = unfinished.filter((x) => x.kind === 'Mock exam');
  const done = exams.filter((e) => e.status === 'graded').slice(0, 10);

  return (
    <Page title="Mock exams" wide={open.length > 0 || done.length > 0}>
      {/* An exam left midway comes first, as on Home and Unfinished: one tap back to where she stopped. */}
      {open.length > 0 && (
        <section className="tile" aria-labelledby="mk-open">
          <h2 id="mk-open">Continue where you left off</h2>
          <ul className="list">
            {open.map((x, i) => (
              <li key={x.key}>
                <ResumeRow item={x} primary={i === 0} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mock-layout">
        <form
          className="tile"
          // The app says what is wrong under the field, not the browser in a bubble.
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) return void start();
            // Not ready: take her to the note that says what is missing.
            const note = document.getElementById('mk-check');
            note?.focus();
            note?.scrollIntoView({ block: 'center' });
          }}
        >
          <h2>New exam</h2>
          <p className="muted">Answers are graded only after you submit.</p>

          <fieldset className="kn-answers">
            <legend>How you take it</legend>
            {/* The one choice that changes the whole exam, so each option says what it means. */}
            <div className="kn-answer-grid">
              <label className="kn-answer" data-selected={form === 'digital'}>
                <input type="radio" name="form" checked={form === 'digital'} onChange={() => setForm('digital')} />
                <span className="kn-answer__radio" aria-hidden="true" />
                <span>
                  <strong>On screen</strong>
                  <span className="caption">Booklet and bubble sheet on screen, with the timer.</span>
                </span>
              </label>
              <label className="kn-answer" data-selected={form === 'printed'}>
                <input type="radio" name="form" checked={form === 'printed'} onChange={() => setForm('printed')} />
                <span className="kn-answer__radio" aria-hidden="true" />
                <span>
                  <strong>Printed</strong>
                  <span className="caption">Print it, answer with a pencil, then enter the answers.</span>
                </span>
              </label>
            </div>
          </fieldset>

          <div className="grid-2">
            <div className="kn-field">
              <label htmlFor="mk-part">Part</label>
              <Select
                id="mk-part"
                value={part}
                onChange={(v) => {
                  setPart(v as Area);
                  setSubjects(null);
                }}
              >
                {partsFor(settings.level).map((a) => (
                  <option key={a} value={a}>
                    {PARTS[a].name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="kn-field">
              <label htmlFor="mk-len">Number of items</label>
              <Select id="mk-len" value={length} onChange={(v) => setLength(v as Length)}>
                <option value="short">Short: {SHORT} items</option>
                <option value="half">Half: {Math.round(PARTS[part].items / 2)} items</option>
                <option value="full">Full: {PARTS[part].items} items</option>
              </Select>
            </div>
            {form === 'digital' && (
              <div className="kn-field">
                <label htmlFor="mk-min">Time limit, in minutes</label>
                <input
                  className="kn-input"
                  id="mk-min"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder={defaultLimit === null ? undefined : String(defaultLimit)}
                  aria-describedby="mk-min-help"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                />
                <span id="mk-min-help" className="kn-hint">
                  {defaultLimit === null ? 'Leave it blank for no timer.' : `Leave it blank for ${defaultLimit} minutes.`} 0 turns the timer off.
                </span>
              </div>
            )}
          </div>

          <fieldset className="stack-sm">
            <legend className="label">Subjects</legend>
            <p className="caption">Items come from your quizzes in the subjects you pick, split evenly between them.</p>
            {all.map((s) => (
              <label key={s.id} className="kn-check">
                <input type="checkbox" checked={subjects.includes(s.id)} onChange={() => toggle(s.id)} />
                {s.name} <span className="caption">({have.get(s.id) ?? 0})</span>
              </label>
            ))}
          </fieldset>

          {form === 'printed' && (
            <fieldset className="stack-sm">
              <legend className="label">Paper</legend>
              <div className="grid-2">
                <div className="kn-field">
                  <label htmlFor="mk-size">Paper size</label>
                  <Select id="mk-size" value={paper.size} onChange={(v) => setPaper({ ...paper, size: v as PaperSize })}>
                    <option value="folio">Folio 8.5×13 (long bond)</option>
                    <option value="letter">Letter (short bond)</option>
                    <option value="a4">A4</option>
                  </Select>
                </div>
                <div className="kn-field">
                  <label htmlFor="mk-cols">Booklet columns</label>
                  <Select id="mk-cols" value={paper.columns} onChange={(v) => setPaper({ ...paper, columns: Number(v) as 1 | 2 })}>
                    <option value={2}>2 columns (saves paper)</option>
                    <option value={1}>1 column</option>
                  </Select>
                </div>
              </div>
              <label className="kn-check">
                <input type="checkbox" checked={paper.large} onChange={(e) => setPaper({ ...paper, large: e.target.checked })} />
                Large print (14 pt)
              </label>
              <label className="kn-check">
                <input type="checkbox" checked={paper.answerKey} onChange={(e) => setPaper({ ...paper, answerKey: e.target.checked })} />
                Add an answer key page, to fold away
              </label>
            </fieldset>
          )}

          <div id="mk-check" tabIndex={-1} role="status" className={ready ? undefined : 'kn-notice'}>
            {!subjects.length ? (
              <p>Pick at least one subject.</p>
            ) : ready ? (
              <p>
                {n} items, {need[0] === need[need.length - 1] ? need[0] : `${need[need.length - 1]} to ${need[0]}`} per subject.{' '}
                {form === 'digital' && (limit === null ? 'Timer off.' : `${limit} minutes.`)}
              </p>
            ) : (
              <div className="stack-sm">
                <p>Some subjects need more quiz questions for this many items:</p>
                <ul className="list">
                  {short.map((x) => (
                    <li key={x.id} className="spread">
                      <span>
                        {subareaName(x.id)}: {x.have} of {x.need}
                      </span>
                      <Link className={btn.secondary} to={`/quizzes/new?area=${part}&sub=${x.id}`}>
                        New {subareaName(x.id)} quiz
                      </Link>
                    </li>
                  ))}
                </ul>
                {length !== 'short' && (
                  <div>
                    <button type="button" className={btn.secondary} onClick={() => setLength('short')}>
                      Use {SHORT} items
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="form-actions">
            <button type="submit" className={btn.primary}>
              {form === 'digital' ? 'Start exam' : 'Make printable exam'}
            </button>
          </div>
        </form>

        {done.length > 0 && (
          <section className="tile" aria-labelledby="mk-done">
            <div className="spread">
              <h2 id="mk-done">Past exams</h2>
              <Link to="/mock/results">All results</Link>
            </div>
            <AttemptTable
              nameHead="Exam"
              rows={done.map((e) => {
                const sc = examScore(e, qmap);
                return { key: e.id, to: `/mock/${e.id}/results`, name: e.label, at: e.submittedAt ?? e.updatedAt, correct: sc.correct, total: sc.total, pct: sc.pct };
              })}
            />
          </section>
        )}
      </div>
    </Page>
  );
}
