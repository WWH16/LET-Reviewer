import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useExams, useQuestionMap, useSettings } from '../../db/hooks';
import { saveExam } from '../../db/repo';
import { PARTS, partsFor, timeLimit } from '../../domain/let-config';
import { drawMock, quotas } from '../../domain/examDraw';
import { counts } from '../../domain/quiz';
import { subjectsOf } from '../../domain/subjects';
import { count } from '../../domain/words';
import type { Area, MockExam, PaperSize } from '../../domain/types';
import { examLink, newExam } from './newExam';
import { btn } from '../../ui/btn';
import { Select } from '../../ui/Select';
import { AttemptTable } from '../../ui/AttemptTable';
import { PaperExams, ResumeCards, useUnfinished } from '../practice/resume';
import { examScore } from '../../domain/scoring';
import { Empty } from '../../ui/Empty';
import { IconTile } from '../../ui/IconTile';
import { readDraft, writeDraft } from '../../db/draft';

type Length = 'short' | 'half' | 'full';
const LENGTHS: { id: Length; name: string; items: (area: Area) => number }[] = [
  { id: 'short', name: 'Short', items: () => 25 },
  { id: 'half', name: 'Half', items: (a) => Math.round(PARTS[a].items / 2) },
  { id: 'full', name: 'Full', items: (a) => PARTS[a].items },
];
/** The parts' names cut to fit a row of three; screen readers get the full name. */
const SHORT_NAME: Record<Area, string> = { GenEd: 'General', ProfEd: 'Professional', Major: 'Specialization' };

/** The last setup, kept on this device, so the next exam starts from it. Minutes are as typed; blank is the LET's own time. */
type Setup = { form: 'digital' | 'printed'; part: Area | null; subjects: string[] | null; minutes: Partial<Record<Length, string>>; paper: NonNullable<MockExam['paper']> };
const DRAFT = 'mock-setup';

/**
 * Mock exams: three ready-made lengths, each with its own time and its own Start. Subjects and paper stay folded
 * under them, since the usual setting is right most of the time.
 */
export function MockSetup() {
  const qmap = useQuestionMap();
  const exams = useExams();
  const settings = useSettings();
  const unfinished = useUnfinished();
  const [last] = useState(() => readDraft<Setup>(DRAFT));
  const [form, setForm] = useState<'digital' | 'printed'>(last?.form ?? 'digital');
  const [picked, setPart] = useState<Area | null>(last?.part ?? null);
  // Null until changed: then every subject with questions is in.
  const [pickedSubjects, setSubjects] = useState<string[] | null>(last?.subjects ?? null);
  // A setup saved before each length had its own time holds one string here.
  const [minutes, setMinutes] = useState<Setup['minutes']>(typeof last?.minutes === 'object' ? last.minutes : {});
  const [paper, setPaper] = useState<NonNullable<MockExam['paper']>>(last?.paper ?? { size: 'folio', columns: 2, large: false, answerKey: true });
  const [starting, setStarting] = useState<Length | null>(null);
  const navigate = useNavigate();
  useEffect(() => writeDraft(DRAFT, { form, part: picked, subjects: pickedSubjects, minutes, paper } satisfies Setup), [form, picked, pickedSubjects, minutes, paper]);

  if (!qmap || !exams || !settings || !unfinished) return <Page title="Mock exams">{null}</Page>;

  // No questions anywhere yet: nothing to draw an exam from, so the first step is a quiz.
  if (![...qmap.values()].some(counts))
    return (
      <Page title="Mock exams">
        <Empty icon="mock" title="Mock exams come from your quizzes" text="Make a quiz first. A mock exam draws its items from your quiz questions.">
          <Link className={btn.primary} to="/quizzes/new">
            Make a quiz
          </Link>
        </Empty>
      </Page>
    );

  const parts = partsFor(settings.level);
  const part = picked && parts.includes(picked) ? picked : parts[0];
  const pool = [...qmap.values()].filter((q) => counts(q) && q.area === part);
  const have = new Map<string, number>();
  for (const q of pool) have.set(q.subarea, (have.get(q.subarea) ?? 0) + 1);
  const all = subjectsOf(part, settings.subjects, pool);
  const subjects = pickedSubjects ?? all.filter((s) => have.has(s.id)).map((s) => s.id);
  // Kept in the part's own order, so the list and the draw read the same way.
  const toggle = (id: string) =>
    setSubjects(all.map((s) => s.id).filter((x) => (x === id ? !subjects.includes(id) : subjects.includes(x))));

  const lengths = LENGTHS.map((l) => {
    const n = l.items(part);
    const need = quotas(subjects.length, n);
    const short = subjects.map((id, i) => ({ id, missing: need[i] - (have.get(id) ?? 0) })).filter((x) => x.missing > 0);
    const usual = timeLimit(part, 'real', n);
    const typed = minutes[l.id]?.trim() ?? '';
    // 0 turns the timer off; a blank field takes the usual time.
    const limit = typed === '' ? usual : Math.max(0, Math.round(Number(typed)) || 0) || null;
    return { ...l, n, short, missing: short.reduce((s, x) => s + x.missing, 0), usual, limit, ready: subjects.length > 0 && short.length === 0 };
  });
  const firstReady = lengths.find((l) => l.ready)?.id;

  const start = async (l: (typeof lengths)[number]) => {
    if (starting) return;
    setStarting(l.id);
    const used = new Set(exams.flatMap((e) => e.itemIds));
    const itemIds = drawMock(pool, subjects, l.n, used);
    const exam = newExam({ part, form, itemIds, qmap, subjects, paper, settings, labels: exams.map((e) => e.label), timeLimitMin: l.limit });
    try {
      await saveExam(exam);
    } finally {
      setStarting(null);
    }
    navigate(examLink(exam));
  };

  const left = unfinished.filter((x) => x.kind === 'Mock exam');
  const open = left.filter((x) => !x.printed);
  const waiting = left.filter((x) => x.printed);
  const done = exams.filter((e) => e.status === 'graded').slice(0, 10);

  return (
    <Page
      title="Mock exams"
      wide
      actions={
        <div className="kn-segmented" role="group" aria-label="Part">
          {parts.map((a) => (
            <button key={a} type="button" aria-pressed={a === part} aria-label={PARTS[a].name} onClick={() => (setPart(a), setSubjects(null))}>
              {SHORT_NAME[a]}
            </button>
          ))}
        </div>
      }
    >
      <ul className="list-plain lengths" aria-label={`New ${PARTS[part].name} exam`}>
        {lengths.map((l) => (
          <li key={l.id} className="tile">
            <h2>{l.name}</h2>
            <p>
              <span className="figure">{l.n}</span> <span className="figure-unit">items</span>
            </p>
            <label className="minutes">
              <input
                className="kn-input"
                type="number"
                inputMode="numeric"
                min={0}
                aria-label={`Minutes for the ${l.name.toLowerCase()} exam`}
                aria-describedby="mk-min-help"
                value={minutes[l.id] ?? String(l.usual ?? '')}
                onChange={(e) => setMinutes({ ...minutes, [l.id]: e.target.value })}
                // Left blank, the field shows the usual time again, since that is what the exam will use.
                onBlur={(e) => !e.target.value.trim() && setMinutes({ ...minutes, [l.id]: undefined })}
              />
              minutes
            </label>
            {l.ready ? (
              <div className="row">
                <button type="button" className={l.id === firstReady ? btn.primary : btn.secondary} aria-busy={starting === l.id} aria-label={`${form === 'digital' ? 'Start' : 'Print'} the ${l.name.toLowerCase()} exam`} onClick={() => start(l)}>
                  {form === 'digital' ? 'Start' : 'Print'}
                </button>
              </div>
            ) : subjects.length ? (
              <div className="row">
                <Link className={btn.quiet} to={`/quizzes/new?area=${part}&sub=${encodeURIComponent(l.short[0].id)}`}>
                  Make a quiz
                </Link>
                <span className="caption">Needs {count(l.missing, 'more question')}</span>
              </div>
            ) : (
              <p className="caption">Pick at least one subject.</p>
            )}
          </li>
        ))}
      </ul>
      <p id="mk-min-help" className="caption">
        Change the minutes as you like. 0 turns the timer off.
      </p>

      <details className="tile fold">
        <summary>
          <span className="tiled">
            <IconTile icon={form === 'digital' ? 'monitor' : 'printer'} tone="olive" />
            <span>
              {subjects.length === all.length ? 'All subjects' : `${subjects.length} of ${all.length} subjects`}, {form === 'digital' ? 'on screen' : 'printed'}
            </span>
          </span>
          <span className={btn.quiet} aria-hidden="true">
            Change
          </span>
        </summary>
        <div className="grid-2">
          <fieldset className="stack-sm">
            <legend className="label">Subjects</legend>
            {all.map((s) => (
              <label key={s.id} className="kn-check">
                <input type="checkbox" checked={subjects.includes(s.id)} onChange={() => toggle(s.id)} />
                <span>
                  {s.name} <span className="caption">{count(have.get(s.id) ?? 0, 'question')}</span>
                </span>
              </label>
            ))}
            <p className="caption">The items split evenly between the subjects you pick.</p>
          </fieldset>
          <div className="stack">
            <div className="kn-field">
              <span>How you take it</span>
              <div className="kn-segmented" role="group" aria-label="How you take it">
                <button type="button" aria-pressed={form === 'digital'} onClick={() => setForm('digital')}>
                  On screen
                </button>
                <button type="button" aria-pressed={form === 'printed'} onClick={() => setForm('printed')}>
                  Printed
                </button>
              </div>
              <span className="kn-hint">{form === 'digital' ? 'Booklet and bubble sheet on screen, with the timer.' : 'Print it, answer with a pencil, then scan or enter the answers.'}</span>
            </div>
            {form === 'printed' && (
              <>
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
                <label className="kn-check">
                  <input type="checkbox" checked={paper.large} onChange={(e) => setPaper({ ...paper, large: e.target.checked })} />
                  Large print (14 pt)
                </label>
                <label className="kn-check">
                  <input type="checkbox" checked={paper.answerKey} onChange={(e) => setPaper({ ...paper, answerKey: e.target.checked })} />
                  Add an answer key, hidden until the exam is graded
                </label>
              </>
            )}
          </div>
        </div>
      </details>

      {open.length > 0 && (
        <section className="stack" aria-labelledby="mk-open">
          <h2 id="mk-open">Continue where you left off</h2>
          <ResumeCards items={open} />
        </section>
      )}
      {waiting.length > 0 && <PaperExams items={waiting} />}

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
    </Page>
  );
}
