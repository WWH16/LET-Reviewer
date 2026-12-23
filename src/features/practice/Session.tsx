import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Icon } from '../../ui/Icon';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { Stem } from '../../ui/Stem';
import { useQuestionMap, useSettings } from '../../db/hooks';
import { db } from '../../db/db';
import { dropTake, flagQuestion, getTakes, nowIso, recordAttempt, saveSettings, uuid } from '../../db/repo';
import { saveError } from '../../db/saveError';
import { shuffle } from '../../domain/examDraw';
import { counts } from '../../domain/quiz';
import { choiceOrder, originalKey, shown } from '../../domain/choices';
import { missCounts } from '../../domain/scoring';
import { dueForReview, REVIEW_SIZE } from '../../domain/study';
import { dayKey, tickMs, timeWarning } from '../../domain/dates';
import { paceMs } from '../../domain/let-config';
import { KEYS, type Key, type QuizTake, type TakeResult } from '../../domain/types';
import { btn } from '../../ui/btn';
import { Empty } from '../../ui/Empty';
import { Dialog } from '../../ui/Dialog';
import { FullScreenButton } from '../../ui/FullScreenButton';
import { requestSync } from '../../sync/trigger';
import { subareaName } from '../../domain/subjects';
import { CheckChoice } from '../quizzes/CheckChoice';
import { NextSteps, TakeResults } from '../quizzes/TakeResults';

/** mm:ss for the timed quiz's clock. */
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * One take of a quiz. The take is saved with each answer, so leaving midway keeps her place: Unfinished lists it
 * and Continue (`&take=`) picks up at the next unanswered question. Finishing or ending the take clears it, and its
 * address then leads to its results. A look that answers nothing leaves nothing behind.
 * With Check at the end on, right and wrong wait for the results, as in the LET. It is one setting for every quiz, review and
 * practice, chosen on the first question, the quiz page or Settings, and changed any time with the closed eye at the top.
 *
 * `mode=review` asks the missed questions due again, and `mode=flagged` the flagged ones, from every subject. Neither
 * is saved as a take, and their answers belong to no take: what is due or flagged comes from the questions and
 * answers, so leaving midway and coming back asks what is still left.
 */
export function Session() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const quizId = params.get('quiz') ?? '';
  const mode = params.get('mode');
  const review = mode === 'review';
  const mixed = review || mode === 'flagged';
  const noun = review ? 'review' : mixed ? 'practice' : 'quiz';
  const title = review ? 'Review' : mixed ? 'Practice' : 'Quiz';
  /** Due questions this review leaves for the next one. */
  const [moreDue, setMoreDue] = useState(0);
  const qmap = useQuestionMap();
  const settings = useSettings();
  const [take, setTake] = useState<QuizTake | null>(null);
  const [i, setI] = useState(0);
  const [chosen, setChosen] = useState<Key | null>(null);
  /** Check pressed with no choice yet: says so under the choices until she picks one. */
  const [needChoice, setNeedChoice] = useState(false);
  /** Why the answer could not be saved: shown by the button, with the choice kept so she can press it again. */
  const [notSaved, setNotSaved] = useState('');
  const saving = useRef(false);
  const [checked, setChecked] = useState(false);
  const [eliminated, setEliminated] = useState<Set<string>>(new Set());
  const [done, setDone] = useState(false);
  // The X asks first once she has answered something, as Duolingo and Pocket Prep do; a stray tap ended it before.
  const [ending, setEnding] = useState(false);
  const [run, setRun] = useState(0);
  // The clock counts only time with the quiz on screen, as a mock exam's does: none while the phone is locked or another
  // app is open. `spent` is the time so far in ms, and `clock` what the screen shows of it in a timed quiz.
  const spent = useRef(0);
  const lastTick = useRef(performance.now());
  const [clock, setClock] = useState(0);
  const tick = () => {
    const now = performance.now();
    spent.current += tickMs(now - lastTick.current, document.visibilityState === 'visible');
    lastTick.current = now;
    return spent.current;
  };
  const [timeUp, setTimeUp] = useState(false);
  /** The clock when this question came up. */
  const shownAt = useRef(0);
  const qHeading = useRef<HTMLHeadingElement>(null);
  const fbHeading = useRef<HTMLHeadingElement>(null);
  const resHeading = useRef<HTMLHeadingElement>(null);

  // Opens the take once: the saved one named in the URL, or a new shuffle of the quiz.
  useEffect(() => {
    if (!qmap || take) return;
    (async () => {
      const takeId = params.get('take');
      const saved = mixed ? undefined : (await getTakes()).find((t) => t.id === takeId && t.quizId === quizId);
      // Back, or a reload, after the take has ended: its results, not the quiz again. Retake (`run`) goes on with a new one.
      if (takeId && !saved && !mixed && !run && (await db.attempts.filter((a) => a.takeId === takeId).first()))
        return navigate(`/quizzes/results/${encodeURIComponent(takeId)}`, { replace: true });
      const live = saved?.items.filter((id) => qmap.get(id) && counts(qmap.get(id)!));
      let next: QuizTake;
      if (saved && live?.length) next = { ...saved, items: live, results: saved.results.filter((r) => live.includes(r.id)) };
      else {
        let items: string[];
        if (review) {
          const due = dueForReview(await db.attempts.toArray(), qmap, dayKey(new Date()));
          setMoreDue(Math.max(0, due.length - REVIEW_SIZE));
          items = shuffle(due.slice(0, REVIEW_SIZE));
        } else if (mixed) {
          items = shuffle([...qmap.values()].filter((q) => q.flagged && counts(q)).map((q) => q.id));
        } else {
          const all = [...qmap.values()].filter((q) => counts(q) && q.quizId === quizId);
          // `&only=missed` asks the questions ever missed; `&only=<take id>` the ones missed in that take.
          const only = params.get('only');
          const misses = only
            ? missCounts((await db.attempts.where('questionId').anyOf(all.map((q) => q.id)).toArray()).filter((a) => only === 'missed' || a.takeId === only), qmap)
            : null;
          items = shuffle(misses?.size ? all.filter((q) => misses.has(q.id)) : all).map((q) => q.id);
        }
        next = {
          id: uuid(),
          quizId,
          timed: params.get('timed') === '1',
          ...(Number(params.get('min')) > 0 && { limitMs: Number(params.get('min')) * 60000 }),
          items,
          orders: Object.fromEntries(items.map((id) => [id, choiceOrder(qmap.get(id)!)])),
          results: [],
          spentMs: 0,
          updatedAt: nowIso(),
        };
      }
      setTake(next);
      setI(Math.min(next.results.length, next.items.length - 1));
      setDone(next.items.length > 0 && next.results.length >= next.items.length);
      spent.current = next.spentMs;
      lastTick.current = performance.now();
      shownAt.current = next.spentMs;
      setClock(next.spentMs);
      // The URL names the take, so a reload continues it instead of starting over.
      if (takeId !== next.id)
        setParams(
          (p) => {
            p.set('take', next.id);
            return p;
          },
          { replace: true },
        );
    })();
  }, [qmap, take, quizId, review, mixed, params, setParams, run, navigate]);

  const items = take?.items ?? null;
  const results: TakeResult[] = take?.results ?? [];
  const timed = !!take?.timed;
  /** Right and wrong wait for the results: no verdict and no running score on the way. */
  const atEnd = !!settings?.answersAtEnd;
  const limitMs = !timed || !items || !qmap ? 0 : (take?.limitMs ?? items.reduce((s, id) => s + paceMs(qmap.get(id)!.area), 0));
  const leftMs = limitMs - clock;
  useEffect(() => {
    if (!items?.length || done) return;
    const onTick = () => {
      const ms = tick();
      if (timed) setClock(ms);
    };
    const t = window.setInterval(onTick, 1000);
    document.addEventListener('visibilitychange', onTick);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onTick);
    };
  }, [timed, items, done]);
  /** Ends the take when the time runs out. Set by the question on screen. */
  const outOfTime = useRef(() => {});
  useEffect(() => {
    if (!timed || !items?.length || done || timeUp || leftMs > 0) return;
    setTimeUp(true);
    outOfTime.current();
  }, [timed, items, done, timeUp, leftMs]);

  useEffect(() => {
    shownAt.current = tick();
    if (i > 0) qHeading.current?.focus();
  }, [i]);

  useEffect(() => {
    if (checked) fbHeading.current?.focus();
  }, [checked]);

  // A finished or ended take leaves Unfinished, and its answers go to the account. Never on each answer.
  useEffect(() => {
    if (!done || !take) return;
    resHeading.current?.focus();
    dropTake(take.id);
    requestSync();
  }, [done, take]);

  // Shortcuts listen on the window, so they work wherever focus is: on the page heading when
  // question 1 opens, or on the page after a click on empty space. Only a question screen sets a handler.
  const keyHandler = useRef<((e: KeyboardEvent) => void) | null>(null);
  keyHandler.current = null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current?.(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!items || !take || !qmap || !settings) return <Page title={title} titleHidden>{null}</Page>;

  if (!items.length)
    return (
      <Page title={title}>
        {review ? (
          <Empty icon="check" title="Nothing to review" text="A question you miss comes back here the next day.">
            <Link className={btn.primary} to="/">
              Back to Home
            </Link>
          </Empty>
        ) : mixed ? (
          <Empty icon="flag" title="No flagged questions" text="In a quiz, the flag at the top keeps a question to practice again.">
            <Link className={btn.primary} to="/quizzes">
              Back to Quizzes
            </Link>
          </Empty>
        ) : (
          <Empty icon="practice" title="This quiz has no questions left" text="Its questions were removed, or it is not on this device.">
            <Link className={btn.primary} to="/quizzes">
              Back to Quizzes
            </Link>
          </Empty>
        )}
      </Page>
    );

  const orders = new Map(Object.entries(take.orders));
  /** A new take: the whole quiz, or with `only`, the questions missed in that take. */
  const restart = (only?: string) => {
    setTake(null);
    setI(0);
    setChosen(null);
    setNeedChoice(false);
    setNotSaved('');
    setChecked(false);
    setEliminated(new Set());
    setDone(false);
    setTimeUp(false);
    // Drop the URL's take, so the open effect shuffles afresh.
    setParams(
      (p) => {
        p.delete('take');
        p.delete('only');
        if (only) p.set('only', only);
        return p;
      },
      { replace: true },
    );
    setRun((r) => r + 1);
  };

  const quizLink = `/quiz/${encodeURIComponent(quizId)}`;
  if (done) {
    const chosenBy = new Map(results.map((r) => [r.id, r.chosen]));
    const first = qmap.get(items[0])!;
    const subject = subareaName(first.subarea);
    return (
      <Page
        title={`${title} results`}
        wide
        crumbs={
          review
            ? [{ to: '/', label: 'Home' }]
            : [{ to: '/quizzes', label: 'Quizzes' }, mixed ? { to: '/quizzes/flagged', label: 'Flagged questions' } : { to: quizLink, label: `${subject} quiz` }]
        }
      >
        <TakeResults
          items={items.map((id) => ({ q: shown(qmap.get(id)!, orders.get(id)), chosen: chosenBy.get(id) ?? null }))}
          timeMs={take.spentMs}
          limitMs={timed ? limitMs : undefined}
          timeUp={timeUp}
          scoreRef={resHeading}
          actions={
            review ? (
              <>
                {moreDue > 0 && (
                  <button type="button" className={btn.primary} onClick={() => restart()}>
                    Review {Math.min(moreDue, REVIEW_SIZE)} more
                  </button>
                )}
                <Link className={moreDue > 0 ? btn.secondary : btn.primary} to="/">
                  Back to Home
                </Link>
              </>
            ) : mixed ? (
              <>
                <button type="button" className={btn.primary} onClick={() => restart()}>
                  Practice again
                </button>
                <Link className={btn.secondary} to="/quizzes/flagged">
                  Back to Flagged questions
                </Link>
              </>
            ) : (
              <NextSteps
                retake={() => restart()}
                practice={() => restart(take.id)}
                missed={results.filter((r) => !r.correct).length}
                area={first.area}
                subarea={first.subarea}
              />
            )
          }
        />
      </Page>
    );
  }

  const q = shown(qmap.get(items[i])!, orders.get(items[i]));
  const isLast = i === items.length - 1;
  const correct = chosen === q.answer;
  const lastMinute = leftMs < 60000;

  /** One answer a question: none while one saves, or before the next question shows. */
  const answered = () => saving.current || results.some((r) => r.id === q.id);
  /** Saves the choice as the answer to this question. Only one that is kept counts. */
  const keep = async (choice: Key) => {
    const saved = { ...take, results: [...results, { id: q.id, chosen: choice, correct: choice === q.answer }], spentMs: Math.round(tick()) };
    saving.current = true;
    try {
      // A review's or practice's answers belong to no take, so Past results lists quizzes only.
      await recordAttempt(
        {
          questionId: q.id,
          chosen: originalKey(orders.get(q.id), choice),
          ms: Math.round(spent.current - shownAt.current),
          mode: mixed ? 'review' : 'quiz',
          ...(!mixed && { takeId: take.id }),
        },
        mixed ? undefined : saved,
      );
    } finally {
      saving.current = false;
    }
    setTake(saved);
  };
  // A choice she has picked counts, though there was no time left to press Check.
  outOfTime.current = async () => {
    try {
      if (chosen && !answered()) await keep(chosen);
    } finally {
      setDone(true);
    }
  };

  const check = async () => {
    if (checked || answered()) return;
    if (!chosen) {
      setNeedChoice(true);
      document.querySelector<HTMLInputElement>(`input[name="q-${q.id}"]`)?.focus();
      return;
    }
    setNotSaved('');
    try {
      await keep(chosen);
    } catch (e) {
      return setNotSaved(saveError(e, 'this answer'));
    }
    // The verdict is on the choice that was saved, whatever she pressed meanwhile.
    setChosen(chosen);
    // Checked at the end, nothing about this one shows: the next question opens.
    if (atEnd) next();
    else setChecked(true);
  };
  const next = () => {
    if (isLast) return setDone(true);
    const advance = () => {
      setI(i + 1);
      setChosen(null);
      setNeedChoice(false);
      setChecked(false);
      setEliminated(new Set());
    };
    // A short crossfade between questions where the browser supports view transitions and motion is welcome.
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      document.startViewTransition(() => flushSync(advance));
    else advance();
  };

  /** With nothing answered there is no score to show: back to where this quiz, review or practice starts. */
  const end = () => (results.length ? setEnding(true) : navigate(review ? '/' : mixed ? '/quizzes/flagged' : quizLink, { replace: true }));

  const onKeyDown = (e: KeyboardEvent) => {
    if (!settings.shortcuts || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const t = e.target instanceof HTMLElement ? e.target : document.body;
    if (t.matches('textarea, select, [contenteditable], input:not([type=radio])')) return;
    const k = e.key.toUpperCase();
    const idx = '1234'.indexOf(k);
    const key = (KEYS as readonly string[]).includes(k) ? (k as Key) : idx >= 0 ? KEYS[idx] : null;
    if (key && !checked) {
      e.preventDefault();
      setChosen(key);
      // Off the button last clicked, such as Full screen, so Enter checks the answer instead of pressing it again.
      if (t.closest('button, a')) qHeading.current?.focus({ preventScroll: true });
    } else if (k === 'F') {
      e.preventDefault();
      flagQuestion(q.id, !q.flagged);
    } else if (e.key === 'Enter' && t.tagName !== 'BUTTON' && t.tagName !== 'A') {
      e.preventDefault();
      if (checked) next();
      else check();
    }
  };
  keyHandler.current = onKeyDown;

  return (
    <Page title={title} titleHidden>
      <div className="kn-game quiz">
        {/* Where she is: the way out, the count, the score or the clock, and one bar per question. */}
        <div className="kn-game-status">
          <span className="quiz-tools">
            <button type="button" className={`${btn.quiet} icon-btn`} aria-label={`End ${noun}`} data-tip={`End ${noun}`} onClick={end}>
              <Icon name="cross" />
            </button>
            {/* Keeps the question in Flagged questions, on Quizzes, to practice again or fix. */}
            <button
              type="button"
              className={`${btn.quiet} icon-btn`}
              aria-pressed={!!q.flagged}
              aria-label="Flag this question"
              aria-keyshortcuts={settings.shortcuts ? 'F' : undefined}
              data-tip={q.flagged ? 'Flagged' : 'Flag this question'}
              onClick={() => flagQuestion(q.id, !q.flagged)}
            >
              <Icon name="flag" filled={q.flagged} />
            </button>
            {/* Right and wrong wait for the results, as in the LET. One setting for every quiz, so it stays as she leaves it. */}
            <button
              type="button"
              className={`${btn.quiet} icon-btn`}
              aria-pressed={atEnd}
              aria-label="Check at the end"
              data-tip={atEnd ? 'Check each answer' : 'Check at the end'}
              onClick={() => saveSettings({ answersAtEnd: !atEnd })}
            >
              <Icon name="eye-closed" />
            </button>
            <FullScreenButton />
          </span>
          <span className="quiz-count">
            Question {i + 1} of {items.length}
          </span>
          <strong className="quiz-score">
            {timed && (
              <span className={`quiz-timer ${lastMinute ? 'is-low' : ''}`} role="timer" aria-label={`Time left ${mmss(leftMs)}`}>
                <Icon name={lastMinute ? 'alert' : 'timer'} /> {mmss(leftMs)}
                {lastMinute && ' left'}
              </span>
            )}
            {timed && (
              <span className="sr-only" role="status">
                {timeWarning(leftMs, limitMs)}
              </span>
            )}
            {!atEnd && <span>Score {results.filter((r) => r.correct).length}</span>}
          </strong>
          {items.length > 1 && (
            <div className="kn-game-progress" aria-hidden="true" style={{ gap: items.length > 30 ? 1 : undefined }}>
              {items.map((id, k) => (
                <span key={id} data-state={k < results.length ? 'done' : k === i ? 'current' : undefined} />
              ))}
            </div>
          )}
        </div>

        <div className="kn-game-round">
          <p className="kn-eyebrow">{subareaName(q.subarea)}</p>
          <h2 ref={qHeading} tabIndex={-1} className="sr-only">
            Question {i + 1} of {items.length}
          </h2>
          <Stem id={`stem-${q.id}`} lang={q.lang} text={q.stem} />
          {q.media && <p className="kn-notice">Figure: {q.media.alt}</p>}

          <ChoiceGroup
            key={q.id}
            name={`q-${q.id}`}
            labelledBy={`stem-${q.id}`}
            lang={q.lang}
            choices={q.choices}
            value={chosen}
            describedBy={needChoice && !chosen ? 'need-choice' : undefined}
            onChange={(k) => (setChosen(k as Key), setNeedChoice(false))}
            locked={checked}
            correct={q.answer}
            eliminated={eliminated}
            onToggleEliminate={(k) =>
              setEliminated((s) => {
                const n = new Set(s);
                if (n.has(k)) n.delete(k);
                else n.add(k);
                return n;
              })
            }
          />

          {/* The foot of the question, always in sight: what the check says, then the button. The first question asks when to
              check, since Take on a list, Home and Past results all start a quiz without its page. */}
          <div className="quiz-actions">
            {i === 0 && !checked && !notSaved && !(needChoice && !chosen) && <CheckChoice />}
            {checked && (
              <div className="kn-game-feedback" data-outcome={correct ? 'correct' : undefined}>
                <h3 ref={fbHeading} tabIndex={-1}>
                  <Icon name={correct ? 'check' : 'cross'} />
                  {correct ? 'Correct' : `Not quite. The answer is ${q.answer}.`}
                </h3>
                <p lang={q.lang}>{q.explanation || 'No explanation saved for this question.'}</p>
                <p className="sr-only">The choices are locked.</p>
              </div>
            )}
            {/* Beside the button she pressed: on phones the choices' end is out of sight behind this bar. */}
            {needChoice && !chosen && (
              <p id="need-choice" role="alert" className="kn-error">
                <Icon name="alert" /> Choose an answer first.
              </p>
            )}
            {notSaved && !checked && (
              <p role="alert" className="kn-error">
                <Icon name="alert" /> {notSaved}
              </p>
            )}
            <div className="kn-game-actions">
              {checked ? (
                <button type="button" className={btn.primary} onClick={next} aria-keyshortcuts={settings.shortcuts ? 'Enter' : undefined}>
                  {isLast ? 'See results' : 'Next question'}
                  {settings.shortcuts && <kbd className="kbd-inline" aria-hidden="true">Enter</kbd>}
                </button>
              ) : (
                <button type="button" className={btn.primary} onClick={check} aria-keyshortcuts={settings.shortcuts ? 'Enter' : undefined}>
                  {atEnd ? (isLast ? 'See results' : 'Next question') : 'Check answer'}
                  {settings.shortcuts && <kbd className="kbd-inline" aria-hidden="true">Enter</kbd>}
                </button>
              )}
            </div>
          </div>
        </div>

        {i === 0 && !checked && (
          <div className="stack-sm caption quiz-tips">
            <p>
              The <Icon name="eye-closed" />
              <span className="sr-only">Check at the end</span> button at the top switches between checking each answer and checking at the end, any time.
            </p>
            <p>
              The <Icon name="strike" />
              <span className="sr-only">Eliminate</span> button on a choice crosses it out while you think.
            </p>
            <p>
              The <Icon name="flag" />
              <span className="sr-only">Flag</span> button at the top keeps a question in Flagged questions, on Quizzes, to practice again or fix.
            </p>
            {settings.shortcuts && (
              <p className="kbd-hint">
                <kbd>A</kbd> to <kbd>D</kbd> or <kbd>1</kbd> to <kbd>4</kbd> choose. <kbd>Enter</kbd> {atEnd ? 'goes to the next question' : 'checks, then goes next'}. <kbd>F</kbd> flags.
              </p>
            )}
          </div>
        )}
      </div>
      <Dialog open={ending} onClose={() => setEnding(false)} title={`End this ${noun}?`}>
        <p>
          You have answered {results.length} of {items.length}. Ending shows your results now.
        </p>
        <div className="row">
          <button type="button" className={btn.primary} data-autofocus onClick={() => setEnding(false)}>
            Keep going
          </button>
          <button
            type="button"
            className={btn.secondary}
            onClick={() => {
              setEnding(false);
              setDone(true);
            }}
          >
            End {noun}
          </button>
        </div>
      </Dialog>
    </Page>
  );
}
