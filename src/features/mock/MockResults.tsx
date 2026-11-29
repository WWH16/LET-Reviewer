import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { AnswerReview } from '../../ui/AnswerReview';
import { useExam, useExams, useQuestionMap, useSettings } from '../../db/hooks';
import { formatClock } from '../../domain/dates';
import { LEVEL_WEIGHTS, PARTS, PART_FLOOR, paceMs } from '../../domain/let-config';
import { examItem, examScore, projectedRating } from '../../domain/scoring';
import type { Area } from '../../domain/types';
import { RatingCard } from '../progress/RatingCard';
import { counts } from '../../domain/quiz';
import { subjectsOf } from '../../domain/subjects';
import { shuffle } from '../../domain/examDraw';
import { saveExam, updateExam } from '../../db/repo';
import { examLink, newExam } from './newExam';
import { btn } from '../../ui/btn';
import { Icon } from '../../ui/Icon';
import { Dialog } from '../../ui/Dialog';
import { AsyncButton } from '../../ui/AsyncButton';
import { useAnnounce } from '../../ui/Status';

export function MockResults() {
  const { id } = useParams();
  const exam = useExam(id);
  const exams = useExams();
  const qmap = useQuestionMap();
  const settings = useSettings();
  const location = useLocation();
  const [retakeSubs, setRetakeSubs] = useState<string[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const announce = useAnnounce();
  const navigate = useNavigate();
  const scoreRef = useRef<HTMLParagraphElement>(null);
  const timeUp = (location.state as { timeUp?: boolean } | null)?.timeUp;

  useEffect(() => {
    if (timeUp) scoreRef.current?.focus();
  }, [timeUp]);

  // Back to top shows once the score is out of view.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const toTop = () =>
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  const latestByPart = useMemo(() => {
    if (!exams || !qmap) return {};
    const out: Partial<Record<Area, { pct: number; label: string }>> = {};
    for (const e of exams) if (e.status === 'graded' && !out[e.part]) out[e.part] = { pct: examScore(e, qmap).pct, label: e.label };
    return out;
  }, [exams, qmap]);

  if (!exam || !qmap || !settings || !exams) return <Page title="Exam results">{null}</Page>;
  if (exam.deleted)
    return (
      <Page title="Exam removed">
        <p>
          {exam.label} was removed. <Link to="/mock/results">See all mock results</Link>
        </p>
      </Page>
    );
  if (exam.status !== 'graded')
    return (
      <Page title="Not graded yet">
        <p>
          This exam has not been submitted. <Link to={exam.form === 'digital' ? `/mock/${exam.id}` : `/mock/${exam.id}/entry`}>Go back to it</Link>
        </p>
      </Page>
    );

  const s = examScore(exam, qmap);
  const weight = LEVEL_WEIGHTS[settings.level][exam.part];
  const rating = projectedRating(
    settings.level,
    Object.fromEntries(Object.entries(latestByPart).map(([a, v]) => [a, v!.pct])),
  );

  // Pacing: the time at which k items had been answered, against the real LET pace.
  const times = Object.values(exam.answeredAt).sort((a, b) => a - b);
  const pace = paceMs(exam.part);
  const checkpoints = [0.25, 0.5, 0.75, 1]
    .map((f) => Math.max(1, Math.round(exam.itemIds.length * f)))
    .filter((k) => k <= times.length)
    .map((k) => ({ k, at: times[k - 1], target: k * pace }));

  const hasPacing = exam.form === 'digital' && checkpoints.length > 0;

  // The breakdown by subject, in the part's own order.
  const tally = new Map<string, { right: number; total: number }>();
  exam.itemIds.forEach((_, i) => {
    const q = examItem(exam, i, qmap);
    if (!q) return;
    const t = tally.get(q.subarea) ?? { right: 0, total: 0 };
    t.total++;
    if (q.answer !== null && exam.answers[String(i + 1)] === q.answer) t.right++;
    tally.set(q.subarea, t);
  });
  const bySubject = subjectsOf(exam.part, settings.subjects, [...tally.keys()].map((subarea) => ({ area: exam.part, subarea })))
    .filter((s) => tally.has(s.id))
    .map((s) => ({ id: s.id, name: s.name, ...tally.get(s.id)!, pct: (tally.get(s.id)!.right / tally.get(s.id)!.total) * 100 }));
  const weakest = bySubject.length > 1 ? bySubject.reduce((w, x) => (x.pct < w.pct ? x : w)) : null;

  const again = retakeSubs ?? bySubject.map((x) => x.id);
  const againIds = exam.itemIds.filter((id) => {
    const q = qmap.get(id);
    return q && counts(q) && again.includes(q.subarea);
  });
  const allIds = exam.itemIds.filter((id) => {
    const q = qmap.get(id);
    return q && counts(q);
  });
  // Items not answered right: wrong or left blank, and still in her quizzes.
  const missedIds = exam.itemIds.filter((id, i) => {
    const q = examItem(exam, i, qmap);
    return q && counts(q) && exam.answers[String(i + 1)] !== q.answer;
  });
  const retake = async (ids: string[]) => {
    const next = newExam({
      part: exam.part,
      form: exam.form,
      itemIds: shuffle(ids),
      qmap,
      subjects: [...new Set(ids.map((id) => qmap.get(id)!.subarea))],
      paper: exam.paper,
      settings,
      labels: exams.map((e) => e.label),
    });
    await saveExam(next);
    navigate(examLink(next));
  };

  return (
    <Page
      title={`${exam.label} results`}
      wide
      crumbs={[
        { to: '/mock', label: 'Mock exams' },
        { to: '/mock/results', label: 'Mock results' },
      ]}
    >
      {timeUp && <p className="notice">Time is up. Your answers were submitted.</p>}
      {/* One summary strip, as the quiz results: the score and its standing first, the next step at its end.
          The rating, the subjects and the pacing pair up under it. */}
      <section className="tile tile-inverse summary-strip" aria-labelledby="mr-score">
        <div className="stack-sm">
          <h2 id="mr-score" className="label">
            {PARTS[exam.part].name}, {exam.form === 'digital' ? 'digital' : 'printed'} exam
          </h2>
          <p ref={scoreRef} tabIndex={-1} className="score">
            <span className="display">
              {s.correct}/{s.total}
            </span>{' '}
            <span className="display-unit">{s.pct.toFixed(1)}%</span>
          </p>
          <p>
            {s.pct >= PART_FLOOR ? `Above the ${PART_FLOOR}% minimum for a part.` : `Below the ${PART_FLOOR}% minimum. Any part under ${PART_FLOOR}% fails the whole exam.`}
            {weight ? ` This part is ${Math.round(weight * 100)}% of your rating.` : ''}
          </p>
          <p className="meta">
            Time {exam.form === 'digital' ? formatClock(exam.elapsedMs) : exam.totalMin !== null ? `${exam.totalMin} min (entered)` : 'not entered'}
            {exam.timeLimitMin !== null && ` of ${exam.timeLimitMin} min`}
          </p>
        </div>
        <div className="row summary-actions">
          <button type="button" className={btn.primary} disabled={!allIds.length} onClick={() => retake(allIds)}>
            Retake {allIds.length} items
          </button>
          {missedIds.length > 0 && missedIds.length < allIds.length && (
            <button type="button" className={btn.secondary} onClick={() => retake(missedIds)}>
              Only the {missedIds.length} missed
            </button>
          )}
          <Link className={btn.secondary} to="/mock">
            New mock exam
          </Link>
        </div>
      </section>

      <div className="bento pairs">
        <RatingCard rating={rating} warned={s.pct < PART_FLOOR ? exam.part : undefined} fromMocks className="span-3">
          <p className="meta">
            Projected from your latest mock in each part:{' '}
            {Object.entries(latestByPart)
              .map(([a, v]) => `${PARTS[a as Area].name} ${v!.pct.toFixed(0)}% (${v!.label})`)
              .join(', ')}
            .
          </p>
        </RatingCard>

        <section className="tile span-3" aria-labelledby="mr-subjects">
          <h2 id="mr-subjects">By subject</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">Subject</th>
                <th scope="col" className="num">
                  Correct
                </th>
                <th scope="col" className="num">
                  Score
                </th>
              </tr>
            </thead>
            <tbody>
              {bySubject.map((x) => (
                <tr key={x.id}>
                  <th scope="row">
                    {x.name}
                    {weakest?.id === x.id && <span className="meta">, weakest</span>}
                  </th>
                  <td className="num">
                    {x.right} / {x.total}
                  </td>
                  <td className="num">{Math.round(x.pct)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          {weakest && (
            <Link to={`/quizzes/${exam.part}/${weakest.id}`}>Practice {weakest.name} in Quizzes</Link>
          )}
        </section>

        {/* One subject has nothing to pick, so the strip's Retake covers it. */}
        {bySubject.length > 1 && (
          <section className="tile span-3" aria-labelledby="mr-retake">
            <h2 id="mr-retake">Retake some subjects</h2>
            <p className="meta">The picked subjects' questions in a new order, with the choices shuffled again.</p>
            <fieldset className="stack-sm">
              <legend className="sr-only">Subjects to retake</legend>
              {bySubject.map((x) => (
                <label key={x.id} className="check">
                  <input
                    type="checkbox"
                    checked={again.includes(x.id)}
                    onChange={() => setRetakeSubs(bySubject.map((y) => y.id).filter((y) => (y === x.id ? !again.includes(y) : again.includes(y))))}
                  />
                  {x.name} <span className="meta">({x.total} items)</span>
                </label>
              ))}
            </fieldset>
            <div className="row">
              <button type="button" className={btn.primary} disabled={!againIds.length} onClick={() => retake(againIds)}>
                Retake {againIds.length} items
              </button>
            </div>
          </section>
        )}

        {hasPacing && (
          <section className="tile span-3" aria-labelledby="mr-pace">
            <h2 id="mr-pace">Pacing</h2>
            <p className="muted">When you reached each mark, next to the time the real LET gives for that many items.</p>
            <table>
              <thead>
                <tr>
                  <th scope="col">Answered</th>
                  <th scope="col" className="num">
                    Time
                  </th>
                  <th scope="col" className="num">
                    Real LET
                  </th>
                </tr>
              </thead>
              <tbody>
                {checkpoints.map((c) => (
                  <tr key={c.k}>
                    <th scope="row">{c.k} items</th>
                    <td className="num">
                      {formatClock(c.at)}
                      {c.at > c.target ? ', behind' : ''}
                    </td>
                    <td className="num">{formatClock(c.target)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>

      <AnswerReview
        idPrefix="mr"
        blankLabel="Unanswered"
        items={exam.itemIds.flatMap((_, i) => {
          const q = examItem(exam, i, qmap);
          return q ? [{ n: i + 1, q, chosen: exam.answers[String(i + 1)] ?? null, flagged: exam.flags.includes(i + 1) }] : [];
        })}
      />

      <div className="row">
        <Link className={btn.primary} to="/mock">
          New exam
        </Link>
        <Link className={btn.secondary} to="/">
          Home
        </Link>
        <button type="button" className={btn.quiet} onClick={() => setConfirmDelete(true)}>
          Remove exam
        </button>
      </div>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Remove ${exam.label}?`}>
        <p>It comes off Mock results. Your answers still count in Stats.</p>
        <div className="row">
          <button type="button" className={btn.primary} data-autofocus onClick={() => setConfirmDelete(false)}>
            Keep it
          </button>
          <AsyncButton
            className={btn.secondary}
            onClick={async () => {
              await updateExam(exam.id, { deleted: true });
              announce('Exam removed', () => updateExam(exam.id, { deleted: false }));
              navigate('/mock/results');
            }}
          >
            Remove exam
          </AsyncButton>
        </div>
      </Dialog>
      {scrolled && (
        <button type="button" className={`${btn.primary} to-top`} aria-label="Back to top" title="Back to top" onClick={toTop}>
          <Icon name="arrow-up" size={20} />
        </button>
      )}
    </Page>
  );
}
