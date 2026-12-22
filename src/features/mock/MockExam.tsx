import { memo, useCallback, useEffect, useRef, useState, type MutableRefObject, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { Stem } from '../../ui/Stem';
import { BubbleGrid } from '../../ui/BubbleGrid';
import { Dialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { useExam, useExamQuestions, useSettings } from '../../db/hooks';
import { answerExam, gradeExam, saveSettings, toggleExamFlag, updateExam } from '../../db/repo';
import { formatClock } from '../../domain/dates';
import { PARTS } from '../../domain/let-config';
import { KEYS, type Key, type MockExam as Exam, type Question } from '../../domain/types';
import { btn } from '../../ui/btn';
import { focusHeading } from '../../ui/focus';
import { FullScreenButton } from '../../ui/FullScreenButton';
import { requestSync } from '../../sync/trigger';
import { ExamNotFound } from './ExamNotFound';

const MILESTONES = [30, 10, 5, 1];

/**
 * The exam clock. It owns the per-second state so the 150-item booklet does not re-render
 * every second. Time only runs while the page is visible, and is saved every 5 seconds.
 * The display is silent to screen readers; a separate region speaks at 30, 10, 5, 1 minutes (a11y C3).
 */
function Clock({
  exam,
  elapsed,
  onTimeUp,
}: {
  exam: Exam;
  elapsed: MutableRefObject<number>;
  onTimeUp: () => void;
}) {
  const [ms, setMs] = useState(elapsed.current);
  const [milestone, setMilestone] = useState('');
  const limit = exam.timeLimitMin === null ? null : exam.timeLimitMin * 60000;
  const spoken = useRef(new Set(MILESTONES.filter((m) => limit !== null && limit - elapsed.current <= m * 60000)));
  const fired = useRef(false);
  // Kept in a ref: the callback changes on every save, and restarting the clock on each
  // change would save again on cleanup and loop.
  const timeUp = useRef(onTimeUp);
  timeUp.current = onTimeUp;

  useEffect(() => {
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      if (document.visibilityState === 'visible') elapsed.current += now - last;
      last = now;
      setMs(elapsed.current);
      if (limit === null) return;
      const left = limit - elapsed.current;
      for (const m of MILESTONES) {
        if (left <= m * 60000 && !spoken.current.has(m)) {
          spoken.current.add(m);
          setMilestone(`${m} minute${m === 1 ? '' : 's'} remaining`);
        }
      }
      if (left <= 0 && !fired.current) {
        fired.current = true;
        timeUp.current();
      }
    };
    // The next save, 5 seconds on, makes up for one that fails, so that is not worth interrupting her for.
    const save = () => updateExam(exam.id, { elapsedMs: Math.round(elapsed.current) }).catch(() => {});
    const onVis = () => {
      tick();
      if (document.visibilityState === 'hidden') save();
    };
    const t = setInterval(tick, 1000);
    const s = setInterval(save, 5000);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', save);
    return () => {
      clearInterval(t);
      clearInterval(s);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [exam.id, limit, elapsed]);

  return (
    <>
      <span role="timer" aria-live="off" aria-label={limit === null ? 'Time used' : 'Time remaining'} className="timer">
        <Icon name="clock" /> {formatClock(limit === null ? ms : limit - ms)}
      </span>
      <span className="sr-only" role="status" aria-live="polite">
        {milestone}
      </span>
    </>
  );
}

const Item = memo(function Item({
  n,
  q,
  value,
  flagged,
  strict,
  current,
  onAnswer,
  onFlag,
}: {
  n: number;
  q: Question;
  value: Key | null;
  flagged: boolean;
  strict: boolean;
  /** The item the keyboard acts on: A to D answer it, F flags it. */
  current: boolean;
  onAnswer: (n: number, k: Key) => void;
  onFlag: (n: number) => void;
}) {
  return (
    // A group, not a section: a screen reader lists each named section as a landmark, and an exam has up to 150 items.
    <div role="group" className={`kn-game-round item${current ? ' is-current' : ''}`} id={`item-${n}`} aria-labelledby={`item-h-${n}`} aria-current={current || undefined}>
      <div className="spread">
        <h2 id={`item-h-${n}`} tabIndex={-1}>
          <span className="sr-only">Item </span>
          {n}
          {flagged && <span className="sr-only">, flagged</span>}
        </h2>
        <button
          type="button"
          className={`${btn.quiet} kn-btn--sm`}
          aria-pressed={flagged}
          aria-label={`Flag item ${n}`}
          onClick={() => onFlag(n)}
        >
          <Icon name="flag" filled={flagged} /> {flagged ? 'Flagged' : 'Flag'}
        </button>
      </div>
      <Stem id={`item-s-${n}`} lang={q.lang} text={q.stem} />
      {q.media && <p className="kn-notice">Figure: {q.media.alt}</p>}
      {strict ? (
        <ol className="plain-choices" lang={q.lang}>
          {q.choices.map((c) => (
            <li key={c.key}>
              {c.key}. {c.text}
            </li>
          ))}
        </ol>
      ) : (
        <ChoiceGroup
          name={`m-${n}`}
          labelledBy={`item-s-${n}`}
          lang={q.lang}
          choices={q.choices}
          value={value}
          onChange={(k) => onAnswer(n, k as Key)}
        />
      )}
    </div>
  );
});

export function MockExam() {
  const { id } = useParams();
  const exam = useExam(id);
  const qmap = useExamQuestions(exam);
  const settings = useSettings();
  const navigate = useNavigate();
  const elapsed = useRef<number | null>(null);
  const cursor = useRef(0);
  // The item the keys act on: the one she last moved to, answered or flagged. Null until she does.
  const [current, setCurrent] = useState<number | null>(null);
  // Keys listen on the window, so they work wherever focus is; each render sets the handler with fresh values.
  const keyHandler = useRef<((e: KeyboardEvent) => void) | null>(null);
  const jump = useRef<(n: number) => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current?.(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [confirm, setConfirm] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetToggle = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; t: number } | null>(null);
  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    sheetToggle.current?.focus();
  }, []);
  // The phone sheet opens at its top, where Close and the jumps are, wherever its bubbles were scrolled to, and the focus
  // goes there too: it comes last on the page, so by Tab it would be past every question.
  useEffect(() => {
    if (!sheetOpen) return;
    sheetRef.current?.scrollTo(0, 0);
    sheetRef.current?.querySelector('h2')?.focus({ preventScroll: true });
    // Tabbing out of it closes it, or what gets the focus next would be under it. A tap on a question leaves it open.
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('#answer-sheet, dialog') && t.matches(':focus-visible')) setSheetOpen(false);
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [sheetOpen]);
  // Close it with Escape, and with Android's back gesture where CloseWatcher exists,
  // so back closes the sheet instead of leaving the exam.
  useEffect(() => {
    if (!sheetOpen) return;
    const CW = (window as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
    if (CW) {
      const w = new CW();
      w.onclose = closeSheet;
      return () => w.destroy();
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      closeSheet();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen, closeSheet]);
  // Swipe down on the grab handle to dismiss the sheet: it follows the finger, and closes past 80 px or on a quick flick.
  const grab = {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      drag.current = { y: e.clientY, t: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
      if (sheetRef.current) sheetRef.current.style.transition = 'none';
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!drag.current || !sheetRef.current) return;
      sheetRef.current.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y)}px)`;
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!drag.current || !sheetRef.current) return;
      const dy = e.clientY - drag.current.y;
      const speed = dy / Math.max(1, e.timeStamp - drag.current.t);
      drag.current = null;
      sheetRef.current.style.transition = '';
      sheetRef.current.style.transform = '';
      if (dy > 80 || speed > 0.5) closeSheet();
    },
    onPointerCancel: () => {
      drag.current = null;
      if (sheetRef.current) {
        sheetRef.current.style.transition = '';
        sheetRef.current.style.transform = '';
      }
    },
  };
  const [restored, setRestored] = useState<string | null>(null);
  // One-at-a-time view: the item on screen. Until she moves or answers, it is the first item with no answer.
  const [picked, setAt] = useState<number | null>(null);
  const submitting = useRef(false);

  // The clock reads this on its first render, so it is set here and not in an effect.
  if (exam && elapsed.current === null) elapsed.current = exam.elapsedMs;

  // Runs once, when the exam first loads: later saves keep the same id.
  useEffect(() => {
    if (!exam) return;
    const answered = Object.keys(exam.answers).length;
    if (exam.elapsedMs > 0 || answered > 0)
      setRestored(`Exam ${exam.label} restored: ${answered} of ${exam.itemIds.length} answered. The timer was paused while the app was closed.`);
  }, [exam?.id]);

  const onAnswer = useCallback(
    (n: number, k: Key | null) => {
      cursor.current = n;
      setCurrent(n);
      if (id) answerExam(id, n, k, Math.round(elapsed.current ?? 0));
    },
    [id],
  );
  const onFlag = useCallback(
    (n: number) => {
      cursor.current = n;
      setCurrent(n);
      if (id) toggleExamFlag(id, n);
    },
    [id],
  );

  const submit = useCallback(
    async (timeUp: boolean) => {
      if (!exam || submitting.current) return;
      submitting.current = true;
      try {
        await updateExam(exam.id, { elapsedMs: Math.round(elapsed.current ?? 0) });
        const fresh = { ...exam, elapsedMs: Math.round(elapsed.current ?? 0) };
        await gradeExam(fresh);
      } catch (e) {
        // Not graded: the exam stays open as it is, so she can submit again.
        submitting.current = false;
        throw e;
      }
      requestSync();
      navigate(`/mock/${exam.id}/results`, { state: { timeUp } });
    },
    [exam, navigate],
  );
  const onTimeUp = useCallback(() => submit(true), [submit]);

  if (exam === null || exam?.deleted) return <ExamNotFound />;
  if (!exam || !qmap || !settings) return <Page title="Mock exam">{null}</Page>;
  if (exam.status === 'graded' && !submitting.current) return <Navigate to={`/mock/${exam.id}/results`} replace />;
  if (exam.form === 'printed') return <Navigate to={`/mock/${exam.id}/print`} replace />;

  const total = exam.itemIds.length;
  const answered = Object.keys(exam.answers).length;
  const unanswered = total - answered;

  const one = settings.oneAtATime;
  const firstOpen = exam.itemIds.findIndex((_, i) => !(String(i + 1) in exam.answers));
  const at = Math.min(total, picked ?? current ?? (firstOpen === -1 ? total : firstOpen + 1));
  // One at a time shows `at`; the booklet's current item is the one she last moved to, else the first unanswered.
  const cur = one ? at : Math.min(total, current ?? at);
  const goTo = (n: number) => {
    setSheetOpen(false);
    cursor.current = n;
    setCurrent(n);
    // The item must be on the page before it can take focus.
    if (one) flushSync(() => setAt(n));
    const h = document.getElementById(`item-h-${n}`);
    h?.scrollIntoView({ block: 'start' });
    h?.focus({ preventScroll: true });
  };
  // The sheet re-renders only when a bubble changes, so it reads the latest goTo through a ref.
  jump.current = goTo;
  const nextWhere = (test: (n: number) => boolean) => {
    for (let k = 1; k <= total; k++) {
      const n = ((cursor.current + k - 1) % total) + 1;
      if (test(n)) return goTo(n);
    }
  };

  // The numbered squares, as on the results page: filled when answered, a dot when flagged; each one jumps there.
  const map = (
    <ol className="qmap" aria-label="Jump to an item">
      {exam.itemIds.map((_, i) => {
        const n = i + 1;
        const done = exam.answers[String(n)] !== undefined;
        const flagged = exam.flags.includes(n);
        const label = `Item ${n}, ${done ? 'answered' : 'unanswered'}${flagged ? ', flagged' : ''}`;
        return (
          <li key={n}>
            <button type="button" className={`qmap-cell${done ? ' is-answered' : ''}${flagged ? ' is-flagged' : ''}${n === cur ? ' is-current' : ''}`} aria-label={label} data-tip={label} onClick={() => goTo(n)}>
              {n}
            </button>
          </li>
        );
      })}
    </ol>
  );

  const sheet = (
    <BubbleGrid
      label="Answer sheet"
      count={total}
      answers={exam.answers}
      flags={exam.flags}
      current={cur}
      onSelect={onAnswer}
      onJump={(n) => jump.current(n)}
    />
  );

  const nextUnanswered = () => nextWhere((n) => exam.answers[String(n)] === undefined);
  const nextFlagged = () => nextWhere((n) => exam.flags.includes(n));
  // A key that changes an item first brings it into view, so nothing is answered or flagged out of sight.
  const onScreen = (n: number) => {
    const r = document.getElementById(`item-${n}`)?.getBoundingClientRect();
    return !!r && r.bottom > 0 && r.top < window.innerHeight;
  };
  const onCurrent = (f: () => void) => () => (onScreen(cur) ? f() : goTo(cur));
  keyHandler.current = (e: KeyboardEvent) => {
    if (!settings.shortcuts || e.altKey || document.querySelector('dialog[open]')) return;
    // Ctrl or Cmd with Enter asks to submit; the dialog still confirms.
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      setConfirm(true);
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    const t = e.target instanceof HTMLElement ? e.target : document.body;
    // Typing fields keep their keys; so does the answer sheet, whose arrows move between bubbles.
    if (t.closest('input:not([type=radio]), textarea, select, [contenteditable], .bubbles')) return;
    const k = e.key.toUpperCase();
    const pick = (KEYS as readonly string[]).includes(k) ? (k as Key) : '1234'.includes(k) && k !== '' ? KEYS[Number(k) - 1] : null;
    // Enter goes on to the next item; on the last one it asks to submit. A focused button keeps its own Enter.
    if (e.key === 'Enter' && !t.closest('button, a')) {
      e.preventDefault();
      if (cur >= total) setConfirm(true);
      else goTo(cur + 1);
      return;
    }
    const act: (() => void) | null =
      pick && !settings.strictSheet
        ? onCurrent(() => onAnswer(cur, pick))
        : e.key === 'ArrowRight' || k === 'N'
          ? () => goTo(Math.min(total, cur + 1))
          : e.key === 'ArrowLeft' || k === 'P'
            ? () => goTo(Math.max(1, cur - 1))
            : k === 'F' && e.shiftKey
              ? nextFlagged
              : k === 'F'
                ? onCurrent(() => onFlag(cur))
                : k === 'U'
                  ? nextUnanswered
                  : k === 'S'
                    ? // Beside the booklet the sheet is always open, so S moves into it; on a phone it opens the drawer.
                      () =>
                        sheetToggle.current?.offsetParent
                          ? sheetOpen
                            ? closeSheet()
                            : setSheetOpen(true)
                          : sheetRef.current?.querySelector<HTMLElement>(`[data-item="${cur}"] .bubble`)?.focus()
                    : null;
    // Arrows on a choice move between its options, as radio buttons do; the item keys wait for the heading.
    if (!act || (t.matches('input[type=radio]') && e.key.startsWith('Arrow'))) return;
    e.preventDefault();
    // Off the button last clicked, such as Full screen, so Enter goes on to the next item instead of pressing it again.
    if (t.closest('button, a')) document.getElementById(`item-h-${cur}`)?.focus({ preventScroll: true });
    act();
  };

  const jumps = (
    <>
      <button type="button" className={btn.secondary} onClick={nextUnanswered} disabled={!unanswered} aria-keyshortcuts={settings.shortcuts ? 'U' : undefined}>
        Next unanswered
      </button>
      <button type="button" className={btn.secondary} onClick={nextFlagged} disabled={!exam.flags.length} aria-keyshortcuts={settings.shortcuts ? 'Shift+F' : undefined}>
        Next flagged
      </button>
      <button type="button" className={btn.secondary} aria-pressed={one} onClick={() => (setAt(cur), saveSettings({ oneAtATime: !one }))}>
        One at a time
      </button>
    </>
  );

  return (
    <Page title={`${exam.label}, ${PARTS[exam.part].name}`} wide>
      {/* One row: time, the count, the jumps, full screen and Submit. Where the sheet does not fit beside the booklet, a button with the
        count opens it as a drawer, with the jumps in it. */}
      <div className="exam-bar no-print">
        <Clock exam={exam} elapsed={elapsed as MutableRefObject<number>} onTimeUp={onTimeUp} />
        <span className="exam-count exam-wide">
          <span className="num">{answered}</span>/<span className="num">{total}</span> answered
        </span>
        <button
          ref={sheetToggle}
          type="button"
          className={`${btn.secondary} exam-narrow`}
          aria-expanded={sheetOpen}
          aria-controls="answer-sheet"
          aria-keyshortcuts={settings.shortcuts ? 'S' : undefined}
          aria-label={`Answer sheet, ${answered} of ${total} answered`}
          onClick={() => setSheetOpen((o) => !o)}
        >
          <Icon name="mock" />
          <span className="num">
            {answered}/{total}
          </span>
        </button>
        <span className="exam-bar-actions">
          <span className="row exam-wide">{jumps}</span>
          <FullScreenButton />
          <button type="button" className={btn.primary} onClick={() => setConfirm(true)} aria-keyshortcuts={settings.shortcuts ? 'Control+Enter' : undefined}>
            Submit
          </button>
        </span>
      </div>

      {restored && (
        <p className="kn-notice spread">
          <span>{restored}</span>
          <button type="button" className="kn-text-button" onClick={() => (focusHeading(), setRestored(null))}>
            Dismiss
          </button>
        </p>
      )}
      {settings.strictSheet && <p className="muted">Strict answer sheet is on: pick your answers on the answer sheet.</p>}
      {settings.shortcuts && (
        <p className="kbd-hint caption">
          {!settings.strictSheet && (
            <>
              <kbd>A</kbd>–<kbd>D</kbd> answer,{' '}
            </>
          )}
          <kbd>←</kbd> <kbd>→</kbd> previous and next, <kbd>Enter</kbd> next (submit on the last), <kbd>F</kbd> flag, <kbd>U</kbd> next unanswered, <kbd>S</kbd> answer sheet,{' '}
          <kbd>Ctrl</kbd>+<kbd>Enter</kbd> submit.
        </p>
      )}

      <div className="exam">
        <div className="booklet">
          {(one ? [exam.itemIds[at - 1]] : exam.itemIds).map((qid, i) => {
            const q = qmap.get(qid);
            const n = one ? at : i + 1;
            return q ? (
              <Item
                key={qid}
                n={n}
                q={q}
                value={exam.answers[String(n)] ?? null}
                flagged={exam.flags.includes(n)}
                strict={settings.strictSheet}
                current={n === cur}
                onAnswer={onAnswer}
                onFlag={onFlag}
              />
            ) : (
              <section className="kn-game-round item" key={qid}>
                <h2>{n}</h2>
                <p className="muted">This question was removed from its quiz.</p>
              </section>
            );
          })}
          {one && (
            <div className="spread">
              <button type="button" className={btn.secondary} disabled={at <= 1} onClick={() => goTo(at - 1)}>
                Previous
              </button>
              <span className="exam-count">
                Item <span className="num">{at}</span> of <span className="num">{total}</span>
              </span>
              <button type="button" className={btn.primary} disabled={at >= total} onClick={() => goTo(at + 1)}>
                Next
              </button>
            </div>
          )}
        </div>
        <aside
          ref={sheetRef}
          id="answer-sheet"
          className={`sheet stack-sm ${sheetOpen ? 'sheet-drawer' : 'exam-wide'}`}
          aria-label="Answer sheet"
        >
          {sheetOpen && <div className="sheet-grab exam-narrow" aria-hidden="true" {...grab} />}
          <div className="spread">
            <h2 tabIndex={-1}>Answer sheet</h2>
            {sheetOpen && (
              <button type="button" className={`${btn.quiet} kn-btn--sm exam-narrow`} onClick={closeSheet}>
                Close
              </button>
            )}
          </div>
          {/* The drawer also has the jumps and the map of squares, since a phone shows only a few rows of bubbles. */}
          {sheetOpen && (
            <div className="stack-sm exam-narrow">
              <div className="row">{jumps}</div>
              {map}
            </div>
          )}
          {sheet}
        </aside>
      </div>

      {/* The title names only what is left: nothing, unanswered items, flagged items, or both. */}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={
          !unanswered && !exam.flags.length
            ? 'Submit exam?'
            : `Submit exam? ${[unanswered && `${unanswered} unanswered`, exam.flags.length && `${exam.flags.length} flagged`].filter(Boolean).join(', ')}`
        }
      >
        {!unanswered && !exam.flags.length && <p>{total === 1 ? 'The item is answered and not flagged.' : `All ${total} items are answered and none are flagged.`}</p>}
        <p className="muted">After submitting, answers are graded and can no longer change.</p>
        {/* Left and right arrows move between the two buttons; Enter presses the one in focus. */}
        <div
          className="row"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const bs = [...e.currentTarget.querySelectorAll('button')];
            const i = bs.indexOf(document.activeElement as HTMLButtonElement);
            e.preventDefault();
            bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]?.focus();
          }}
        >
          <button type="button" className={btn.primary} data-autofocus onClick={() => setConfirm(false)}>
            Keep answering
          </button>
          <button
            type="button"
            className={btn.secondary}
            onClick={() => {
              setConfirm(false);
              submit(false);
            }}
          >
            Submit now
          </button>
        </div>
      </Dialog>
    </Page>
  );
}
