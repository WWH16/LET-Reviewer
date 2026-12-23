import { useEffect, useMemo, useRef, useState, type FocusEvent, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { focusHeading } from '../../ui/focus';
import { useAnnounce } from '../../ui/Status';
import { FieldError, describedBy } from '../../ui/FieldError';
import { clearDraft, readDraft, writeDraft } from '../../db/draft';
import { useLeaveGuard } from '../../ui/LeaveGuard';
import { copyText } from '../../ui/clipboard';
import { useQuestionMap, useSettings } from '../../db/hooks';
import { importQuestions, nowIso, protectStorage, saveSettings } from '../../db/repo';
import { subjectId, subjectsOf } from '../../domain/subjects';
import { PARTS, partsFor } from '../../domain/let-config';
import { quizPrompt } from '../../domain/prompts';
import { newQuizId, topicTag } from '../../domain/quiz';
import { parsePasted, previewQuiz } from '../../domain/validate';
import type { Area, Subject } from '../../domain/types';
import { count } from '../../domain/words';
import { btn } from '../../ui/btn';
import { IconTile } from '../../ui/IconTile';
import { NumberField } from '../../ui/NumberField';
import { Select } from '../../ui/Select';
import { MajorHint } from '../settings/MajorHint';

const NEW = '__new';
/** A quiz asks for 10 to 150 questions: 150 is the size of one part of the LET. */
const MIN = 10;
const MAX = 150;
const SIZES = [10, 20, 50];
const NEED_TOPIC = 'Type a topic, like Subject-verb agreement.';
const DRAFT = 'new-quiz';
/** What she has picked and typed so far, kept on this device until the quiz is saved or cancelled. */
type QuizDraft = { area: Area | null; sub: string; n: string; topic: string; fromFile: boolean; text: string };

/**
 * Making a quiz is where questions come from: say what it is about on the left, copy the prompt on the right,
 * and paste Claude's reply in the same place. Nothing is saved until you confirm.
 */
export function NewQuiz() {
  const settings = useSettings();
  const qmap = useQuestionMap();
  const [params] = useSearchParams();
  /** The subject of the link she came by, from a subject, a past quiz or Mock exams. A draft comes back first; Start over goes there. */
  const linked = params.get('sub');
  const [last] = useState(() => readDraft<QuizDraft>(DRAFT));
  const [restored, setRestored] = useState(!!last && !!(last.topic || last.text));
  // Linked picks: the part, then a subject in it.
  // Her lists start empty, so each pick can also name a new one here.
  const [pickedArea, setArea] = useState<Area | null>(last?.area ?? null);
  const [subPick, setSubPick] = useState(last?.sub ?? linked ?? '');
  // Adding a subject happens in place of the Subject list: its name, then Add. Cancel keeps the subject she had.
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  // Digits only, never above MAX while she types; below MIN it is read as MIN and set to it when she leaves the field.
  const [nText, setNText] = useState(last?.n ?? String(MIN));
  const n = Math.min(MAX, Math.max(MIN, Number(nText) || MIN));
  /** The count is typed instead of picked. */
  const [otherSize, setOtherSize] = useState(!SIZES.includes(n));
  const [topic, setTopic] = useState(last?.topic ?? '');
  const [fromFile, setFromFile] = useState(last?.fromFile ?? false);
  const [text, setText] = useState(last?.text ?? '');
  /** The reply that Paste from clipboard put another in place of, until she edits the box: Undo paste brings it back. */
  const [replaced, setReplaced] = useState('');
  /** The right card's step: the prompt to copy, or the reply to paste. A saved reply comes back on its own step. */
  const [step, setStep] = useState<'ask' | 'paste'>(last?.text ? 'paste' : 'ask');
  const [copyError, setCopyError] = useState('');
  const [clipError, setClipError] = useState('');
  const [subError, setSubError] = useState('');
  const [topicError, setTopicError] = useState('');
  const [pasteError, setPasteError] = useState('');
  /** The save under way: `take` for Save and take it, `only` for Save only. That button shows the spinner. */
  const [busy, setBusy] = useState<'take' | 'only' | null>(null);
  const navigate = useNavigate();
  const announce = useAnnounce();
  // Typed work is what a refresh or a wrong tap could lose: a topic or a pasted reply.
  const dirty = !!topic.trim() || !!text.trim();
  const guard = useLeaveGuard(dirty, 'New quiz');

  const parts = settings ? partsFor(settings.level) : [];
  const area = parts.find((a) => a === pickedArea) ?? parts.find((a) => a === params.get('area')) ?? parts[0];
  const subs = area && settings && qmap ? subjectsOf(area, settings.subjects, qmap.values()) : [];
  const sub = subs.find((s) => s.id === subPick) ?? subs[0] ?? null;
  /** A name being typed counts at once: Copy prompt and Save add it. */
  const subjectName = adding ? draft.trim() : (sub?.name ?? '');
  const subId = sub?.id ?? '';
  const loaded = !!qmap;
  // With the part and subject as the screen shows them, picked or not: the draft can come back by another link.
  useEffect(() => {
    if (!dirty) clearDraft(DRAFT);
    else if (area && loaded) writeDraft(DRAFT, { area, sub: subId, n: nText, topic, fromFile, text } satisfies QuizDraft);
  }, [dirty, loaded, area, subId, nText, topic, fromFile, text]);
  /** A subject was just added: the list has it a moment later, and takes the focus then. */
  const added = useRef(false);
  useEffect(() => {
    if (!added.current || sub?.id !== subPick) return;
    added.current = false;
    document.getElementById('nq-sub')?.focus();
  });

  const parsed = useMemo(() => parsePasted(text), [text]);
  const preview = useMemo(
    () => (parsed.kind === 'questions' && area ? previewQuiz(parsed.items, { id: 'quiz-new', area, subarea: sub?.id ?? 'new' }, nowIso()) : null),
    [parsed, area, sub],
  );

  if (!settings || !qmap || !area) return <Page title="New quiz">{null}</Page>;
  const prompt = quizPrompt({ area, subject: subjectName || '<subject>', topic: topic.trim() || (fromFile ? 'the attached file' : '<topic>'), fromFile, level: settings.level, major: settings.major, n });
  const back = sub ? `/quizzes/${area}/${sub.id}` : '/quizzes';

  const openAdd = () => (setDraft(''), setDraftError(''), setSubError(''), setAdding(true));
  /** Puts the Subject list back, with focus on it (or on Add a subject while the part has none). */
  const closeAdd = () => {
    flushSync(() => setAdding(false));
    document.getElementById(subs.length ? 'nq-sub' : 'nq-add')?.focus();
  };
  const NEED_NAME = 'Type the subject’s name, or press Cancel.';
  /** The subject named in the field: a new one, or the one she already has by that name. Null while it has no name, which it says. */
  const namedSubject = (): Subject | null => {
    const name = draft.trim();
    if (!name) {
      setDraftError(NEED_NAME);
      document.getElementById('nq-new')?.focus();
      return null;
    }
    return subs.find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? { id: subjectId(name, new Set(subs.map((x) => x.id))), name };
  };
  /** Picks that subject in place of the field, and adds it to this part first if it is new. */
  const pickNamed = async (subject: Subject, focusList: boolean) => {
    if (!subs.includes(subject)) {
      await saveSettings({ subjects: { ...settings.subjects, [area]: [...settings.subjects[area], subject] } });
      if (focusList) announce(`${subject.name} added to ${PARTS[area].name}`);
    }
    added.current = focusList;
    setSubPick(subject.id);
    setAdding(false);
  };
  const addSubject = async (e: FormEvent) => {
    e.preventDefault();
    const subject = namedSubject();
    if (subject) await pickNamed(subject, true);
  };
  /** Leaving the name empty says so, unless she is leaving for Add or Cancel beside it. */
  const leftName = (e: FocusEvent<HTMLInputElement>) => {
    if (!draft.trim() && !e.currentTarget.form?.contains(e.relatedTarget as Node | null)) setDraftError(NEED_NAME);
  };

  /**
   * Step 1 must name a subject and, for a topic quiz, its topic. Shows what is missing under its field and moves
   * there; returns the subject once all is in. One typed but not added yet is added here.
   */
  const stepOneReady = (): Subject | null => {
    const subject = adding ? namedSubject() : sub;
    if (!subject) {
      if (!adding) {
        setSubError(`Add a subject to ${PARTS[area].name} first.`);
        document.getElementById('nq-add')?.focus();
      }
      return null;
    }
    // Not waited for: the browser lets a press copy only right away.
    if (adding) pickNamed(subject, false);
    if (!fromFile && !topic.trim()) {
      setTopicError(NEED_TOPIC);
      document.getElementById('nq-topic')?.focus();
      return null;
    }
    return subject;
  };
  const STEPS = [
    { id: 'ask', label: '1. Copy the prompt' },
    { id: 'paste', label: '2. Paste the reply' },
  ] as const;
  const goTo = (to: 'ask' | 'paste') => {
    flushSync(() => setStep(to));
    document.getElementById(`nq-tab-${to}`)?.focus();
  };
  const startOver = () => {
    clearDraft(DRAFT);
    if (linked) {
      setArea(null);
      setSubPick(linked);
    }
    setTopic('');
    setText('');
    setReplaced('');
    setFromFile(false);
    setNText(String(MIN));
    setOtherSize(false);
    setStep('ask');
    setRestored(false);
    setTopicError('');
    setPasteError('');
    focusHeading();
  };

  const pasteClipboard = async () => {
    setClipError('');
    try {
      const pasted = await navigator.clipboard.readText();
      if (!pasted.trim()) return setClipError('There is no text to paste. In the chat, press Copy first.');
      setText(pasted);
      setPasteError('');
      // She may have corrected what was there by hand, and Ctrl+Z in the box does not bring that back.
      if (text.trim() && text !== pasted) setReplaced(text);
    } catch {
      setClipError('The browser blocked clipboard access. Long-press the box below and choose Paste.');
    }
  };

  const undoPaste = () => {
    document.getElementById('nq-clip')?.focus(); // Undo paste goes away
    setText(replaced);
    setReplaced('');
    setPasteError('');
  };

  const save = async (start: boolean) => {
    const subject = busy ? null : stepOneReady();
    if (!subject) return;
    if (parsed.kind !== 'questions' || !preview?.ready.length) {
      setPasteError(text.trim() ? 'No questions are ready to save. Paste the whole reply from the code block.' : 'Paste Claude’s reply first.');
      document.getElementById('nq-paste')?.focus();
      return;
    }
    setBusy(start ? 'take' : 'only');
    try {
      const subarea = subject.id;
      const now = nowIso();
      const id = newQuizId(now);
      const { ready: qs } = previewQuiz(parsed.items, { id, area, subarea }, now);
      const t = topic.trim() || (fromFile ? 'From a file' : '');
      await importQuestions(t ? qs.map((q) => ({ ...q, tags: [topicTag(t)] })) : qs);
      protectStorage(); // first real data: ask the browser not to evict it
      announce(`${subject.name} quiz saved with ${count(qs.length, 'question')}`);
      clearDraft(DRAFT);
      guard.release();
      navigate(start ? `/session?mode=quiz&quiz=${encodeURIComponent(id)}` : `/quizzes/${area}/${subarea}`);
    } finally {
      setBusy(null);
    }
  };

  const cancel = (
    <Link className={btn.quiet} to={back} onClick={() => (clearDraft(DRAFT), guard.release())}>
      Cancel
    </Link>
  );

  return (
    <Page title="New quiz" wide crumbs={[{ to: '/quizzes', label: 'Quizzes' }, ...(sub ? [{ to: back, label: `${sub.name} quizzes` }] : [])]}>
      {restored && (
        <p className="kn-notice">
          Your unsaved quiz is back as you left it.{' '}
          <button type="button" className="kn-text-button" onClick={startOver}>
            Start over
          </button>
        </p>
      )}
      <div className="halves">
      <section className="tile" aria-labelledby="nq-1">
        <div className="tiled">
          <IconTile icon="lightning" />
          <h2 id="nq-1">Your quiz</h2>
        </div>
        <MajorHint level={settings.level} />
        <div className="kn-form">
          <div className="kn-field">
            <label htmlFor="nq-area">Part</label>
            <Select
              id="nq-area"
              value={area}
              onChange={(v) => {
                setArea(v as Area);
                setSubPick('');
              }}
            >
              {parts.map((a) => (
                <option key={a} value={a}>
                  {PARTS[a].name}
                </option>
              ))}
            </Select>
          </div>
          {adding ? (
            // In place of the Subject list, the same size: the name, Add and Cancel. Enter adds, Escape cancels.
            <form className="kn-field" onSubmit={addSubject} noValidate>
              <label htmlFor="nq-new">New subject in {PARTS[area].name}</label>
              <div className="row add-row">
                <input
                  className="kn-input"
                  id="nq-new"
                  type="text"
                  autoFocus
                  placeholder="English"
                  aria-invalid={!!draftError}
                  aria-describedby={describedBy('nq-new', draftError)}
                  value={draft}
                  onChange={(e) => (setDraft(e.target.value), setDraftError(''))}
                  onBlur={leftName}
                  onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), closeAdd())}
                />
                <button type="submit" className={btn.secondary}>
                  Add
                </button>
                <button type="button" className={btn.quiet} onClick={closeAdd}>
                  Cancel
                </button>
              </div>
              <FieldError input="nq-new" text={draftError} />
            </form>
          ) : sub ? (
            <div className="kn-field">
              <label htmlFor="nq-sub">Subject</label>
              {/* The last option turns the list into a field for the new subject's name; the picked subject stays until she adds one. */}
              <Select id="nq-sub" value={sub.id} onChange={(v) => (v === NEW ? openAdd() : setSubPick(v))}>
                {subs.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
                <option value={NEW}>Add a new subject…</option>
              </Select>
            </div>
          ) : (
            <div className="kn-field">
              <span>Subject</span>
              {/* The button sits where the select would, so it lines up with Part; the note hangs below like a help line. */}
              <div>
                <button type="button" id="nq-add" className={btn.secondary} onClick={openAdd} aria-describedby={describedBy('nq-add', subError, 'nq-sub-help')}>
                  Add a subject
                </button>
              </div>
              <FieldError input="nq-add" text={subError} />
              <span id="nq-sub-help" className="kn-hint">
                No subjects in {PARTS[area].name} yet.
              </span>
            </div>
          )}
          <div className="kn-field">
            <label htmlFor="nq-topic">{fromFile ? 'File name (optional)' : 'Topic'}</label>
            <input
              className="kn-input"
              id="nq-topic"
              type="text"
              required={!fromFile}
              maxLength={120}
              value={topic}
              onChange={(e) => (setTopic(e.target.value), setTopicError(''))}
              onBlur={() => !fromFile && !topic.trim() && setTopicError(NEED_TOPIC)}
              aria-invalid={!!topicError}
              aria-describedby={describedBy('nq-topic', topicError, 'nq-topic-help')}
            />
            <FieldError input="nq-topic" text={topicError} />
            <span id="nq-topic-help" className="kn-hint">
              {fromFile
                ? 'What the file covers, like Module 3 handout. It becomes the quiz name; left blank, the quiz is called From a file.'
                : 'One topic in the subject, like Subject-verb agreement for English.'}
            </span>
          </div>
          <fieldset className="kn-field">
            <legend className="label">Number of questions</legend>
            <div className="row">
              <div className="kn-segmented" role="group" aria-label="Number of questions">
                {SIZES.map((x) => (
                  <button key={x} type="button" aria-pressed={!otherSize && n === x} onClick={() => (setOtherSize(false), setNText(String(x)))}>
                    {x}
                  </button>
                ))}
                <button type="button" aria-pressed={otherSize} onClick={() => setOtherSize(true)}>
                  Other
                </button>
              </div>
              {otherSize && (
                <label className="minutes">
                  <NumberField id="nq-n" min={MIN} max={MAX} value={nText} onChange={setNText} onBlur={() => setNText(String(n))} />
                  questions, from {MIN} to {MAX}
                </label>
              )}
            </div>
          </fieldset>
          {/* The chat reads the file, not the app. */}
          <label className="kn-check">
            <input type="checkbox" checked={fromFile} onChange={(e) => (setFromFile(e.target.checked), setTopicError(''))} />
            Questions from a file I&rsquo;ll attach in the chat
          </label>
        </div>
      </section>

      <section className="tile" aria-label="Claude">
        <div className="kn-tabs" role="tablist" aria-label="Steps">
          {STEPS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              id={`nq-tab-${x.id}`}
              className="kn-tab"
              aria-selected={step === x.id}
              aria-controls={`nq-panel-${x.id}`}
              tabIndex={step === x.id ? 0 : -1}
              onClick={() => setStep(x.id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') goTo(x.id === 'ask' ? 'paste' : 'ask');
              }}
            >
              {x.label}
            </button>
          ))}
        </div>

        <div className="stack" id="nq-panel-ask" role="tabpanel" aria-labelledby="nq-tab-ask" hidden={step !== 'ask'}>
          <div className="kn-field">
            <label htmlFor="nq-prompt" className="sr-only">
              Prompt
            </label>
            <textarea id="nq-prompt" className="kn-input mono" readOnly rows={12} value={prompt} aria-describedby={describedBy('nq-prompt', copyError, 'nq-prompt-help')} />
            <span id="nq-prompt-help" className="kn-hint">
              {fromFile
                ? 'Paste it into a new Claude chat, attach your file, and send it. The reply comes back as one code block.'
                : 'Paste it into a new Claude chat and send it. The reply comes back as one code block.'}
            </span>
            <FieldError input="nq-prompt" text={copyError} alert />
          </div>
          <div className="row">
            <button
              type="button"
              className={btn.primary}
              onClick={async () => {
                if (!stepOneReady()) return;
                setCopyError('');
                if (!(await copyText(prompt))) {
                  const box = document.getElementById('nq-prompt') as HTMLTextAreaElement;
                  box.focus();
                  box.select();
                  setCopyError('The browser blocked copying. The prompt is selected: copy it with a long press or Ctrl+C, then go to step 2.');
                  return;
                }
                // The reply goes in the same place, so it is ready when you come back from the chat.
                goTo('paste');
                announce('Prompt copied. Send it in a new chat, then paste the reply here.');
              }}
            >
              Copy prompt
            </button>
            {cancel}
          </div>
        </div>

        <div className="stack" id="nq-panel-paste" role="tabpanel" aria-labelledby="nq-tab-paste" hidden={step !== 'paste'}>
        {/* Selecting the text by hand misses brackets or picks up the chat's own words; the code block's button copies exactly the JSON. */}
        <p className="caption">
          In the chat, press <strong>Copy</strong> at the top right of the code block. Do not select the text by hand.
        </p>
        <div className="row">
          {/* In a new tab, so this screen keeps its place. */}
          <a className={btn.secondary} href="https://claude.ai/new" target="_blank" rel="noreferrer">
            Open Claude
          </a>
          <button type="button" id="nq-clip" className={btn.secondary} onClick={pasteClipboard}>
            Paste from clipboard
          </button>
        </div>
        {clipError && <p role="alert">{clipError}</p>}
        <div className="kn-field">
          <div className="field-head">
            <label htmlFor="nq-paste">Claude&rsquo;s reply</label>
            {replaced && (
              <button type="button" className="kn-text-button" onClick={undoPaste}>
                Undo paste
              </button>
            )}
          </div>
          <textarea
            className="kn-input mono"
            id="nq-paste"
            rows={8}
            value={text}
            spellCheck={false}
            aria-invalid={!!pasteError}
            aria-describedby={describedBy('nq-paste', pasteError)}
            onChange={(e) => (setText(e.target.value), setPasteError(''), setReplaced(''))}
          />
          <FieldError input="nq-paste" text={pasteError} />
        </div>

        <div role="status" className="stack-sm">
          {parsed.kind === 'not-json' && (
            <p>No question list found. In the chat, press Copy at the top of the code block, then paste here again.</p>
          )}
          {(parsed.kind === 'unknown' || parsed.kind === 'backup') && (
            <p>This is not a question list. Send the prompt from step 1 in a new chat, then paste that reply here.</p>
          )}
          {preview && (
            <p>
              <strong>
                {preview.ready.length} question{preview.ready.length === 1 ? '' : 's'} ready
              </strong>
              {preview.invalid.length > 0 && `, ${preview.invalid.length} left out`}
              {preview.repeats > 0 && `, ${preview.repeats} repeated and kept once`}.
            </p>
          )}
          {/* An empty list is the prompt's answer for a file the chat could not read. */}
          {preview && preview.ready.length + preview.invalid.length === 0 && (
            <p>
              {fromFile
                ? 'Claude sent no questions, so it could not read your file. Attach the file again with the prompt and send it.'
                : 'Claude sent no questions. Send the prompt again in a new chat.'}
            </p>
          )}
          {parsed.kind === 'questions' && parsed.answerCount !== undefined && parsed.answerCount !== parsed.items.length && (
            <p className="kn-notice">
              The chat wrote {count(parsed.items.length, 'question')} but {count(parsed.answerCount, 'answer')}, so some answers may sit on the wrong
              question. Any with no answer, or an answer that does not match its choices, is left out below. For a clean quiz, ask
              the chat: &ldquo;Write exactly one answer for every
              question, with answerText copied from its choice.&rdquo;
            </p>
          )}
          {replaced && <span className="sr-only">The reply in the box was replaced. Undo paste brings it back.</span>}
        </div>
        {parsed.kind === 'questions' && parsed.truncatedAfter !== null && (
          <p className="kn-notice">
            The reply was cut off after item {parsed.truncatedAfter}. Ask Claude to &ldquo;continue from item {parsed.truncatedAfter + 1}&rdquo; and
            make a second quiz from it.
          </p>
        )}
        {preview && preview.invalid.length > 0 && (
          <ul className="list">
            {preview.invalid.map((r) => (
              <li key={r.n}>
                <strong>Item {r.n}:</strong> {r.errors.join(' ')}
              </li>
            ))}
          </ul>
        )}

        <div className="row">
          <button type="button" className={btn.primary} aria-disabled={!!busy} aria-busy={busy === 'take'} onClick={() => save(true)}>
            Save and take it
          </button>
          <button type="button" className={btn.secondary} aria-disabled={!!busy} aria-busy={busy === 'only'} onClick={() => save(false)}>
            Save only
          </button>
          {cancel}
        </div>
        </div>
      </section>
      </div>
      {guard.dialog}

    </Page>
  );
}
