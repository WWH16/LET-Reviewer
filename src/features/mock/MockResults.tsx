import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { AnswerReview } from '../../ui/AnswerReview';
import { useExam, useExams, useQuestionMap, useSettings } from '../../db/hooks';
import { formatClock } from '../../domain/dates';
import { LEVEL_WEIGHTS, PARTS, PART_FLOOR, PASSING_AVERAGE } from '../../domain/let-config';
import { examItem, examPace, examScore } from '../../domain/scoring';
import type { Area } from '../../domain/types';
import { counts } from '../../domain/quiz';
import { subjectsOf } from '../../domain/subjects';
import { shuffle } from '../../domain/examDraw';
import { saveExam, updateExam } from '../../db/repo';
import { examLink, newExam } from './newExam';
import { btn } from '../../ui/btn';
import { scoreTone } from '../../ui/Gauge';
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
  const [pickError, setPickError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const announce = useAnnounce();
  const navigate = useNavigate();
  const scoreRef = useRef<HTMLHeadingElement>(null);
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
  const time = exam.form === 'digital' ? formatClock(exam.elapsedMs) : exam.totalMin === null ? null : exam.timeLimitMin === null ? `${exam.totalMin} minutes` : String(exam.totalMin);
  const pace = examPace(exam);
  const gap = Math.round(s.pct) - PASSING_AVERAGE;
  const points = `${Math.abs(gap)} point${Math.abs(gap) === 1 ? '' : 's'}`;
  const standing =
    s.pct < PART_FLOOR
      ? `Under the ${PART_FLOOR}% minimum, which fails the whole LET.`
      : gap === 0
        ? 'Right at the passing average.'
        : `${points} ${gap > 0 ? 'over' : 'under'} the passing average.`;

  const again = retakeSubs ?? bySubject.map((x) => x.id);
  const againIds = exam.itemIds.filter((id) => {
    const q = qmap.get(id);
    return q && counts(q) && again.includes(q.subarea);
  });
  const allIds = exam.itemIds.filter((id) => {
    const q = qmap.get(id);
    return q && counts(q);
  });
  // Items not answered right: wrong or left blank, and still in a quiz.
  const missedIds = exam.itemIds.filter((id, i) => {
    const q = examItem(exam, i, qmap);
    return q && counts(q) && exam.answers[String(i + 1)] !== q.answer;
  });
  const someMissed = missedIds.length > 0 && missedIds.length < allIds.length;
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
      {timeUp && <p className="kn-notice">Time is up. Your answers were submitted.</p>}
      {/* The score against the LET's two lines, then what to do about it. */}
      <section className="tile" aria-labelledby="mr-score">
        <div className="spread">
          <div>
            <h2 id="mr-score" ref={scoreRef} tabIndex={-1}>
              {s.correct} of {s.total} right. {standing}
            </h2>
            <p className="caption">
              {PARTS[exam.part].name}, {exam.form === 'digital' ? 'on screen' : 'printed'}.{' '}
              {time === null ? 'Time not entered.' : `Time ${time}${exam.timeLimitMin === null ? '' : ` of ${Math.round(exam.timeLimitMin)} minutes`}.`}
              {pace ? ` That is ${pace.seconds} s per answered item, and the LET allows ${pace.allowed} s.` : ''}
              {weight ? ` This part is ${Math.round(weight * 100)}% of your rating.` : ''}
            </p>
          </div>
          <div className="row">
            {someMissed && (
              <button type="button" className={btn.primary} onClick={() => retake(missedIds)}>
                Practice the {missedIds.length} missed
              </button>
            )}
            {allIds.length > 0 && (
              <button type="button" className={someMissed ? btn.secondary : btn.primary} onClick={() => retake(allIds)}>
                Retake {allIds.length} items
              </button>
            )}
          </div>
        </div>
        <div
          className="pass-line"
          role="img"
          aria-label={`You, ${Math.round(s.pct)}%. The minimum for a part is ${PART_FLOOR}%, and the passing average is ${PASSING_AVERAGE}%.`}
        >
          <strong style={{ left: `clamp(2.7rem, ${s.pct}%, 100% - 2.7rem)` }}>You, {Math.round(s.pct)}%</strong>
          <div className="pass-track">
            <i className={scoreTone(s.pct)} style={{ width: `${s.pct}%` }} />
          </div>
          <span className="is-floor" style={{ right: `${100 - PART_FLOOR}%` }}>
            {PART_FLOOR}% minimum
          </span>
          <span className="is-average" style={{ left: `${PASSING_AVERAGE}%` }}>
            {PASSING_AVERAGE}% passing
          </span>
        </div>
      </section>

      <AnswerReview
        idPrefix="mr"
        blankLabel="Unanswered"
        items={exam.itemIds.flatMap((_, i) => {
          const q = examItem(exam, i, qmap);
          return q ? [{ n: i + 1, q, chosen: exam.answers[String(i + 1)] ?? null, flagged: exam.flags.includes(i + 1) }] : [];
        })}
        beside={
          <div className="stack">
            <section className="tile" aria-labelledby="mr-subjects">
              <h2 id="mr-subjects">By subject</h2>
              <ul className="list">
                {bySubject.map((x) => (
                  <li key={x.id} className="stack-sm">
                    <div className="spread">
                      <Link className="row-name" to={`/quizzes/${exam.part}/${x.id}`}>
                        {x.name}
                      </Link>
                      <span>
                        <span className="caption">
                          {x.right} of {x.total}
                        </span>{' '}
                        <strong className={`num ${scoreTone(x.pct)}`}>{Math.round(x.pct)}%</strong>
                      </span>
                    </div>
                    <div className="kn-progress kn-progress--block">
                      <progress value={x.right} max={x.total} aria-hidden="true" />
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* One subject has nothing to pick, so Retake above covers it. */}
            {bySubject.length > 1 && (
              <details className="tile fold">
                <summary>
                  <span id="mr-retake">Retake some subjects</span>
                  <span className={btn.quiet} aria-hidden="true">
                    Pick
                  </span>
                </summary>
                <div className="stack" role="group" aria-labelledby="mr-retake">
                  <p className="caption">The picked subjects' questions in a new order, with the choices shuffled again.</p>
                  <fieldset className="stack-sm" aria-describedby={pickError ? 'mr-pick-error' : undefined}>
                    <legend className="sr-only">Subjects to retake</legend>
                    {bySubject.map((x) => (
                      <label key={x.id} className="kn-check">
                        <input
                          type="checkbox"
                          checked={again.includes(x.id)}
                          onChange={() => (setPickError(''), setRetakeSubs(bySubject.map((y) => y.id).filter((y) => (y === x.id ? !again.includes(y) : again.includes(y)))))}
                        />
                        {x.name} <span className="caption">({x.total} items)</span>
                      </label>
                    ))}
                  </fieldset>
                  {pickError && (
                    <p id="mr-pick-error" role="alert" className="kn-error">
                      {pickError}
                    </p>
                  )}
                  <div className="row">
                    <button
                      type="button"
                      className={btn.secondary}
                      onClick={() => {
                        if (againIds.length) return retake(againIds);
                        setPickError('Pick at least one subject to retake.');
                        document.querySelector<HTMLInputElement>('[aria-labelledby="mr-retake"] input[type="checkbox"]')?.focus();
                      }}
                    >
                      Retake {againIds.length} items
                    </button>
                  </div>
                </div>
              </details>
            )}
          </div>
        }
      />

      <div className="row">
        <Link className={btn.secondary} to="/mock">
          New exam
        </Link>
        <button type="button" className={btn.quiet} onClick={() => setConfirmDelete(true)}>
          Remove exam
        </button>
      </div>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Remove ${exam.label}?`}>
        <p>It comes off Mock results. Your answers still count in Stats.</p>
        <div className="row">
          <button type="button" className={btn.secondary} data-autofocus onClick={() => setConfirmDelete(false)}>
            Keep it
          </button>
          <AsyncButton
            className={btn.primary}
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
        <button type="button" className={`${btn.quiet} icon-btn to-top`} aria-label="Back to top" data-tip="Back to top" onClick={toTop}>
          <Icon name="arrow-up" />
        </button>
      )}
    </Page>
  );
}
