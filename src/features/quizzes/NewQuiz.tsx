import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Dialog } from '../../ui/Dialog';
import { useAnnounce } from '../../ui/Status';
import { copyText } from '../../ui/clipboard';
import { useQuestionMap, useSettings } from '../../db/hooks';
import { importQuestions, nowIso, protectStorage, saveSettings } from '../../db/repo';
import { subjectId, subjectsOf } from '../../domain/subjects';
import { PARTS, partsFor } from '../../domain/let-config';
import { quizPrompt } from '../../domain/prompts';
import { newQuizId, topicTag } from '../../domain/quiz';
import { parsePasted, previewQuiz } from '../../domain/validate';
import type { Area } from '../../domain/types';
import { btn } from '../../ui/btn';
import { Icon } from '../../ui/Icon';
import { Select } from '../../ui/Select';
import { MajorHint } from '../settings/MajorHint';

const NEW = '__new';
/** A quiz asks for 10 to 150 questions: 150 is the size of one part of the LET. */
const MIN = 10;
const MAX = 150;

/**
 * Making a quiz is where questions come from: pick the part and the subject, copy the prompt to Claude,
 * paste the reply.
 * Nothing is saved until she confirms.
 */
export function NewQuiz() {
  const settings = useSettings();
  const qmap = useQuestionMap();
  const [params] = useSearchParams();
  // Linked picks: the part, then a subject in it.
  // Her lists start empty, so each pick can also name a new one here.
  const [pickedArea, setArea] = useState<Area | null>(null);
  const [subPick, setSubPick] = useState(() => params.get('sub') ?? '');
  // Adding a subject happens in a small dialog: its name, then Add. Cancel keeps the subject she had.
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  // Digits only, never above MAX while she types; below MIN it is read as MIN and set to it when she leaves the field.
  const [nText, setNText] = useState(String(MIN));
  const n = Math.min(MAX, Math.max(MIN, Number(nText) || MIN));
  const [topic, setTopic] = useState('');
  const [fromFile, setFromFile] = useState(false);
  const [text, setText] = useState('');
  const [clipError, setClipError] = useState('');
  /** The save under way: `take` for Save and take it, `only` for Save only. That button shows the spinner. */
  const [busy, setBusy] = useState<'take' | 'only' | null>(null);
  /** The prompt last copied, so the button says Copied until the prompt changes or two seconds pass. */
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);
  const navigate = useNavigate();
  const announce = useAnnounce();

  const parts = settings ? partsFor(settings.level) : [];
  const area = pickedArea ?? (parts.find((a) => a === params.get('area')) || parts[0]);
  const subs = area && settings && qmap ? subjectsOf(area, settings.subjects, qmap.values()) : [];
  const sub = subs.find((s) => s.id === subPick) ?? subs[0] ?? null;
  const subjectName = sub?.name ?? '';
  // A file quiz's questions come from the file, so its name is optional; a topic quiz needs its topic.
  const ready = !!sub && (fromFile || !!topic.trim());

  const parsed = useMemo(() => parsePasted(text), [text]);
  const preview = useMemo(
    () => (parsed.kind === 'questions' && area ? previewQuiz(parsed.items, { id: 'quiz-new', area, subarea: sub?.id ?? 'new' }, nowIso()) : null),
    [parsed, area, sub],
  );

  if (!settings || !qmap || !area) return <Page title="New quiz">{null}</Page>;
  const prompt = quizPrompt({ area, subject: subjectName || '<subject>', topic: topic.trim() || (fromFile ? 'the attached file' : '<topic>'), fromFile, level: settings.level, major: settings.major, n });
  const back = sub ? `/quizzes/${area}/${sub.id}` : '/quizzes';

  const openAdd = () => (setDraft(''), setDraftError(''), setAdding(true));
  /** Adds the subject named in the dialog to this part and picks it. A name she already has picks that one. */
  const addSubject = async (e: FormEvent) => {
    e.preventDefault();
    const name = draft.trim();
    if (!name) {
      setDraftError('Type the subject’s name.');
      return;
    }
    const same = subs.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (same) setSubPick(same.id);
    else {
      const subject = { id: subjectId(name, new Set(subs.map((x) => x.id))), name };
      await saveSettings({ subjects: { ...settings.subjects, [area]: [...settings.subjects[area], subject] } });
      setSubPick(subject.id);
      announce(`${name} added to ${PARTS[area].name}`);
    }
    setAdding(false);
  };

  const pasteClipboard = async () => {
    setClipError('');
    try {
      setText(await navigator.clipboard.readText());
    } catch {
      setClipError('The browser blocked clipboard access. Long-press the box below and choose Paste.');
    }
  };

  const save = async (start: boolean) => {
    if (parsed.kind !== 'questions' || !sub || busy) return;
    setBusy(start ? 'take' : 'only');
    try {
      const subarea = sub.id;
      const now = nowIso();
      const id = newQuizId(now);
      const { ready: qs } = previewQuiz(parsed.items, { id, area, subarea }, now);
      const t = topic.trim() || (fromFile ? 'From a file' : '');
      await importQuestions(t ? qs.map((q) => ({ ...q, tags: [topicTag(t)] })) : qs);
      protectStorage(); // first real data: ask the browser not to evict it
      announce(`${subjectName} quiz saved with ${qs.length} questions`);
      navigate(start ? `/session?mode=quiz&quiz=${encodeURIComponent(id)}` : `/quizzes/${area}/${subarea}`);
    } catch {
      setBusy(null);
      announce('Could not save the quiz. Try again.');
    }
  };

  return (
    <Page title="New quiz" wide crumbs={[{ to: '/quizzes', label: 'Quizzes' }, ...(sub ? [{ to: back, label: `${sub.name} quizzes` }] : [])]}>
      {/* Steps 1 and 2 side by side on wide screens, so the prompt updates beside the choices; step 3 runs below. */}
      <div className="bento">
      <section className="tile stack quiz-pick span-3" aria-labelledby="nq-1">
        <h2 id="nq-1">1. Pick the subject and topic</h2>
        <MajorHint level={settings.level} />
        <div className="quiz-pick-fields">
          <div className="field">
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
          {sub ? (
            <div className="field">
              <label htmlFor="nq-sub">Subject</label>
              {/* The last option opens the Add a subject dialog; the picked subject stays until she adds one. */}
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
            <div className="field">
              <span className="label">Subject</span>
              {/* The button sits where the select would, so it lines up with Part; the note hangs below like a help line. */}
              <div>
                <button type="button" className={btn.secondary} onClick={openAdd} aria-describedby="nq-sub-help">
                  Add a subject
                </button>
              </div>
              <span id="nq-sub-help" className="meta">
                No subjects in {PARTS[area].name} yet.
              </span>
            </div>
          )}
          <div className="field">
            <label htmlFor="nq-n">Number of questions</label>
            {/* Text, not type="number": a number field also takes "e", "-" and decimals. The arrow keys still step. */}
            <input
              id="nq-n"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              list="nq-n-sizes"
              aria-describedby="nq-n-help"
              value={nText}
              onChange={(e) => {
                // Stripped here rather than with maxLength, so a stray letter never blocks the next digit.
                const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
                setNText(digits && Number(digits) > MAX ? String(MAX) : digits);
              }}
              onKeyDown={(e) => {
                const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                setNText(String(Math.min(MAX, Math.max(MIN, n + step))));
              }}
              onBlur={() => setNText(String(n))}
            />
            <datalist id="nq-n-sizes">
              {[10, 20, 50, 100, 150].map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
            <span id="nq-n-help" className="meta">
              From {MIN} to {MAX}.
            </span>
          </div>
          {/* Its own row: a topic is a phrase, wider than the count's narrow track. Copy prompt waits for it. */}
          {/* First, so the field below already reads right for the choice. The chat reads the file, not the app. */}
          <label className="check quiz-pick-topic">
            <input type="checkbox" checked={fromFile} onChange={(e) => setFromFile(e.target.checked)} />
            Questions from a file I&rsquo;ll attach in the chat
          </label>
          <div className="field quiz-pick-topic">
            <label htmlFor="nq-topic">{fromFile ? 'File name (optional)' : 'Topic'}</label>
            <input
              id="nq-topic"
              type="text"
              required={!fromFile}
              maxLength={120}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              aria-describedby="nq-topic-help"
            />
            <span id="nq-topic-help" className="meta">
              {fromFile
                ? 'What the file covers, like Module 3 handout. It becomes the quiz name; left blank, the quiz is called From a file.'
                : 'One topic in the subject, like Subject-verb agreement for English. Type a topic to copy the prompt.'}
            </span>
          </div>
        </div>
      </section>

      <section className="tile stack span-3 prompt-tile" aria-labelledby="nq-2">
        <h2 id="nq-2">2. Ask Claude</h2>
        <div className="field">
          <label htmlFor="nq-prompt">Prompt</label>
          <textarea id="nq-prompt" className="mono" readOnly rows={8} value={prompt} aria-describedby="nq-prompt-help" />
          <span id="nq-prompt-help" className="meta">
            {fromFile
              ? 'Press Copy prompt, then paste it into a new Claude chat, attach your file, and send it. The reply comes back as one code block.'
              : 'Press Copy prompt, then paste it into a new Claude chat and send it. The reply comes back as one code block.'}
          </span>
        </div>
        <div>
          <button
            type="button"
            className={copiedPrompt === prompt ? `${btn.secondary} is-copied` : btn.secondary}
            disabled={!ready}
            onClick={async () => {
              await copyText(prompt);
              setCopiedPrompt(prompt);
              setTimeout(() => setCopiedPrompt((p) => (p === prompt ? null : p)), 2000);
              announce('Prompt copied. Send it in a new chat, then paste the reply below.');
            }}
          >
            {copiedPrompt === prompt ? (
              <>
                <Icon name="check" size={16} />
                Copied
              </>
            ) : (
              'Copy prompt'
            )}
          </button>
        </div>
      </section>
      </div>

      <section className="tile stack" aria-labelledby="nq-3">
        <h2 id="nq-3">3. Paste the reply</h2>
        {/* Selecting the text by hand misses brackets or picks up the chat's own words; the code block's button copies exactly the JSON. */}
        <p className="meta">
          In the chat, press <strong>Copy</strong> at the top right of the code block. Do not select the text by hand.
        </p>
        <div className="row">
          <button type="button" className={btn.secondary} onClick={pasteClipboard}>
            Paste from clipboard
          </button>
        </div>
        {clipError && <p role="alert">{clipError}</p>}
        <div className="field">
          <label htmlFor="nq-paste">Claude&rsquo;s reply</label>
          <textarea id="nq-paste" value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
        </div>

        <div role="status" className="stack-sm">
          {parsed.kind === 'not-json' && (
            <p>No question list found. In the chat, press Copy at the top of the code block, then paste here again.</p>
          )}
          {(parsed.kind === 'unknown' || parsed.kind === 'backup') && (
            <p>This is not a question list. Send the prompt above in a new chat and paste that reply.</p>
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
            <p className="notice">
              The chat wrote {parsed.items.length} questions but {parsed.answerCount} answers, so some answers may sit on the wrong
              question. Any with no answer, or an answer that does not match its choices, is left out below. For a clean quiz, ask
              the chat: &ldquo;Write exactly one answer for every
              question, with answerText copied from its choice.&rdquo;
            </p>
          )}
        </div>
        {parsed.kind === 'questions' && parsed.truncatedAfter !== null && (
          <p className="notice">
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
          <button
            type="button"
            className={btn.primary}
            disabled={!preview?.ready.length || !ready || !!busy}
            aria-busy={busy === 'take'}
            onClick={() => save(true)}
          >
            Save and take it
          </button>
          <button
            type="button"
            className={btn.secondary}
            disabled={!preview?.ready.length || !ready || !!busy}
            aria-busy={busy === 'only'}
            onClick={() => save(false)}
          >
            Save only
          </button>
          <Link className={btn.quiet} to={back}>
            Cancel
          </Link>
        </div>
      </section>

      {/* The dropdown's option that opened the dialog is gone once it closes, so focus goes back to the dropdown. */}
      <Dialog
        open={adding}
        onClose={() => (setAdding(false), requestAnimationFrame(() => document.getElementById('nq-sub')?.focus()))}
        title={`Add a subject to ${PARTS[area].name}`}
      >
        <form className="stack" onSubmit={addSubject} noValidate>
          <div className="field">
            <label htmlFor="nq-new">Subject name</label>
            <input
              id="nq-new"
              type="text"
              placeholder="e.g. English"
              data-autofocus
              aria-invalid={!!draftError}
              aria-describedby={draftError ? 'nq-new-error nq-new-help' : 'nq-new-help'}
              value={draft}
              onChange={(e) => (setDraft(e.target.value), setDraftError(''))}
            />
            {draftError && (
              <p id="nq-new-error" className="field-error">
                <Icon name="alert" size={16} />
                {draftError}
              </p>
            )}
            <span id="nq-new-help" className="meta">
              It joins your {PARTS[area].name} subjects. Rename or remove it later in Settings, Subjects.
            </span>
          </div>
          <div className="row">
            <button type="submit" className={btn.primary}>
              Add subject
            </button>
            <button type="button" className={btn.quiet} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Dialog>
    </Page>
  );
}
