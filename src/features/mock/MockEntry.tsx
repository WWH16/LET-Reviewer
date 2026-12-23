import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { BubbleGrid } from '../../ui/BubbleGrid';
import { Dialog } from '../../ui/Dialog';
import { useExam, useSettings } from '../../db/hooks';
import { clearDraft, readDraft } from '../../db/draft';
import { paperClockKey } from './newExam';
import { answerExam, gradeExam, updateExam } from '../../db/repo';
import { MAX_SCAN_ITEMS, readSheet, withScan } from '../../domain/sheet';
import { KEYS, type Key, type MockExam } from '../../domain/types';
import { count } from '../../domain/words';
import { btn } from '../../ui/btn';
import { Icon } from '../../ui/Icon';
import { NumberField } from '../../ui/NumberField';
import { useAnnounce } from '../../ui/Status';
import { requestSync } from '../../sync/trigger';
import { ExamNotFound } from './ExamNotFound';

/**
 * The answers on a printed sheet: scanned from a photo, which then stays beside what the app read so only the unsure
 * items need a look, or tapped in by hand (plan §8.3). Each tap fills the current item and moves on, so 150 items take
 * about five minutes. "Blank" records an item left unshaded (DX R6).
 */
export function MockEntry() {
  const { id } = useParams();
  const exam = useExam(id);
  const settings = useSettings();
  const navigate = useNavigate();
  const announce = useAnnounce();
  const [picked, setCurrent] = useState<number | null>(null);
  const [typedMinutes, setMinutes] = useState<string | null>(null);
  // Coming here with the paper clock still running counts as stopping it now.
  const [clockMin] = useState(() => {
    const start = id ? readDraft<number>(paperClockKey(id)) : null;
    return start === null ? null : Math.max(1, Math.round((Date.now() - start) / 60000));
  });
  const [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [scanError, setScanError] = useState(false);
  /** The last photo read, what it said, and the items it left unsure. Only on this page: the photo is never saved. */
  const [scanned, setScanned] = useState<{ url: string; answers: MockExam['answers']; unclear: number[] } | null>(null);
  useEffect(() => () => void (scanned && URL.revokeObjectURL(scanned.url)), [scanned]);

  const total = exam?.itemIds.length ?? 0;
  // Opens on the first item with nothing entered. Every tap sets `picked`, so this only places the start.
  const firstOpen = exam ? exam.itemIds.findIndex((_, i) => !(String(i + 1) in exam.answers)) : -1;
  const current = picked ?? (exam ? (firstOpen === -1 ? total : firstOpen + 1) : null);
  const minutes = typedMinutes ?? String(clockMin ?? exam?.totalMin ?? '');
  const unsure = scanned && exam ? scanned.unclear.filter((n) => !(String(n) in exam.answers)) : [];
  const set = (n: number, key: Key | null) => {
    if (!exam) return;
    // Not waited for, so fast typing keeps its place; an answer that could not be saved brings her back to its item.
    answerExam(exam.id, n, key).catch((e) => {
      setCurrent((c) => Math.min(c ?? n, n));
      throw e;
    });
    // After a scan, on to the next unsure item; otherwise the next one on the sheet. Not if she was just brought back.
    setCurrent((c) => (c === picked ? (unsure.find((x) => x !== n) ?? Math.min(total, n + 1)) : c));
  };

  // An effect event reads the latest item and exam, so the listener is attached once, not on every render.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.matches('input, textarea, select, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey || current === null) return;
    if (document.querySelector('dialog[open]')) return;
    const k = e.key.toUpperCase();
    if ((KEYS as readonly string[]).includes(k)) set(current, k as Key);
    // Not Space: that scrolls the page, and pressing it to read on would mark items blank unseen.
    else if (k === '0') set(current, null);
    else if (e.key === 'Backspace') setCurrent(Math.max(1, current - 1));
    else return;
    e.preventDefault();
  });
  const shortcuts = settings?.shortcuts;
  useEffect(() => {
    if (!shortcuts) return;
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shortcuts]);

  if (exam === null || exam?.deleted) return <ExamNotFound />;
  if (!exam || !settings || current === null) return <Page title="Enter answers">{null}</Page>;
  if (exam.status === 'graded') return <Navigate to={`/mock/${exam.id}/results`} replace />;

  const entered = Object.keys(exam.answers).length;
  const blank = Object.values(exam.answers).filter((v) => v === null).length;
  const missing = exam.itemIds.map((_, i) => i + 1).filter((n) => !(String(n) in exam.answers));
  const value = exam.answers[String(current)];

  const grade = async () => {
    const m = Number(minutes);
    await updateExam(exam.id, { totalMin: minutes && m > 0 ? Math.round(m) : null });
    await gradeExam({ ...exam, answers: Object.fromEntries(exam.itemIds.map((_, i) => [String(i + 1), exam.answers[String(i + 1)] ?? null])) });
    clearDraft(paperClockKey(exam.id));
    requestSync();
    navigate(`/mock/${exam.id}/results`);
  };

  /** Reads a photo of the answer sheet into the grid. Nothing is graded until Grade exam. */
  const scan = async (photo: File) => {
    let read: ReturnType<typeof readSheet> = { ok: false };
    try {
      const bmp = await createImageBitmap(photo);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      read = readSheet(ctx.getImageData(0, 0, canvas.width, canvas.height), total);
    } catch {
      // Not an image the browser can open: same message as an unreadable photo.
    }
    setScanError(!read.ok);
    if (!read.ok) return;
    const before = exam.answers;
    const answers = withScan(before, read.answers, scanned?.answers);
    await updateExam(exam.id, { answers });
    setCurrent(read.unclear.find((n) => !(String(n) in answers)) ?? 1);
    setScanned({ url: URL.createObjectURL(photo), answers: read.answers, unclear: read.unclear });
    const changed = Object.keys(before).filter((n) => answers[n] !== before[n]).length;
    if (!changed) return;
    announce(`The scan changed ${count(changed, 'answer')}`, () => {
      updateExam(exam.id, { answers: before });
      setScanned(null);
    });
  };

  const items = (ns: number[]) => `${ns.length === 1 ? 'Item' : 'Items'} ${new Intl.ListFormat('en').format(ns.map(String))} ${ns.length === 1 ? 'was' : 'were'} not clear.`;
  const scanButton = (
    <button type="button" className={btn.secondary} onClick={() => file.current?.click()}>
      <Icon name="camera" /> {scanned ? 'Scan again' : 'Choose a photo'}
    </button>
  );

  return (
    <Page
      title={`Enter answers for ${exam.label}`}
      heading={!scanned ? `Answers for ${exam.label}` : unsure.length ? `Check ${unsure.length} answer${unsure.length === 1 ? '' : 's'}` : 'Ready to grade'}
      wide
      crumbs={[{ to: '/mock', label: 'Mock exams' }, { to: `/mock/${exam.id}/print`, label: `${exam.label} on paper` }]}
      actions={
        <button type="button" className={btn.primary} onClick={() => setConfirm(true)}>
          Grade exam
        </button>
      }
    >
      <p className="muted" role="status">
        {!scanned
          ? 'Scan the sheet, or tap what is shaded on it.'
          : `${total - scanned.unclear.length} of ${total} read. ${scanned.unclear.length ? items(scanned.unclear) : 'Check a few against the photo, then grade.'}`}
      </p>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) scan(f);
        }}
      />

      <div className="halves entry">
        <div className="stack">
          {total <= MAX_SCAN_ITEMS && (
            <section className="tile" aria-labelledby="entry-scan">
              <div className="spread">
                <h2 id="entry-scan">{scanned ? 'Your photo' : 'Scan the sheet'}</h2>
                {scanButton}
              </div>
              {scanError && (
                <p role="alert" className="kn-notice">
                  Could not read the sheet. Retake the photo with all five black squares in view, the paper flat, and no shadow across it.
                </p>
              )}
              {scanned ? (
                <a href={scanned.url} target="_blank" rel="noreferrer" data-tip="Open the photo in full size">
                  <img className="entry-photo" src={scanned.url} alt="Your answer sheet. Opens in full size." />
                </a>
              ) : (
                <p className="caption">Take the photo from above, with all five black squares in view. The app reads it on this device and does not save it.</p>
              )}
            </section>
          )}

          <section className="tile" aria-labelledby="entry-now">
            <div className="spread">
              <h2 id="entry-now">
                Item <span className="num">{current}</span> of <span className="num">{total}</span>
              </h2>
              <p className="exam-count">
                {entered} entered, {blank} blank
              </p>
            </div>
            <div className="entry-pad" role="group" aria-label={`Answer for item ${current}`}>
              {[...KEYS, null].map((k) => (
                <button
                  key={k ?? 'blank'}
                  type="button"
                  className={k ? 'bubble' : 'bubble bubble-blank'}
                  aria-pressed={k ? value === k : value === null}
                  onClick={() => set(current, k)}
                >
                  {k ?? 'Blank'}
                </button>
              ))}
            </div>
            <div className="row">
              {/* Not `disabled` on the first and last item, which would drop the focus as she gets there. */}
              <button type="button" className={btn.secondary} aria-disabled={current <= 1} onClick={() => setCurrent(Math.max(1, current - 1))}>
                Back
              </button>
              <button type="button" className={btn.secondary} aria-disabled={current >= total} onClick={() => setCurrent(Math.min(total, current + 1))}>
                Skip
              </button>
              {settings.shortcuts && <span className="caption kbd-hint">
                  <kbd>A</kbd> to <kbd>D</kbd> shade. <kbd>0</kbd> marks blank. <kbd>Backspace</kbd> goes back.
                </span>}
            </div>
          </section>
        </div>

        <section className="tile" aria-labelledby="entry-all">
          <h2 id="entry-all">{scanned ? 'What the app read' : 'The whole sheet'}</h2>
          <BubbleGrid label="Answers" count={total} answers={exam.answers} current={current} unsure={unsure} withBlank onSelect={set} />
        </section>
      </div>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title={`Grade exam? ${entered} entered, ${blank} blank`}>
        {missing.length > 0 && (
          <p>
            {missing.length === 1 ? `Item ${missing[0]} has` : `${missing.length} items have`} nothing entered and will count as blank
            {missing.length <= 10 ? `: ${missing.join(', ')}` : ''}.
          </p>
        )}
        <div className="kn-field">
          <label htmlFor="entry-min">Minutes it took you (optional)</label>
          <NumberField id="entry-min" min={1} max={999} value={minutes} onChange={setMinutes} />
        </div>
        <div className="row">
          {/* The main button is the safe one: grade once every item has an answer, keep going until then. */}
          <button type="button" className={missing.length ? btn.primary : btn.secondary} data-autofocus={missing.length > 0 || undefined} onClick={() => setConfirm(false)}>
            Keep entering
          </button>
          <button type="button" className={missing.length ? btn.secondary : btn.primary} data-autofocus={missing.length === 0 || undefined} onClick={grade}>
            Grade now
          </button>
        </div>
      </Dialog>
    </Page>
  );
}
