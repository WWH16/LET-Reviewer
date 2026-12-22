import { Fragment, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { useExam, useExamQuestions } from '../../db/hooks';
import { clearDraft, readDraft, writeDraft } from '../../db/draft';
import { updateExam } from '../../db/repo';
import { ExamNotFound } from './ExamNotFound';
import { paperClockKey } from './newExam';
import { formatClock } from '../../domain/dates';
import { PARTS } from '../../domain/let-config';
import { KEYS, type MockExam, type PaperSize } from '../../domain/types';
import { CORNERS, SHEET, TOP_MARK, bubbleAt, numberAt } from '../../domain/sheet';
import { count } from '../../domain/words';
import { btn } from '../../ui/btn';
import { Icon } from '../../ui/Icon';

const at = (x: number, y: number) => ({ left: `${x}mm`, top: `${y}mm` });

const PAGE_SIZE: Record<PaperSize, { css: string; name: string }> = {
  a4: { css: 'A4', name: 'A4' },
  letter: { css: 'letter', name: 'Letter (8.5×11)' },
  folio: { css: '8.5in 13in', name: 'Folio (8.5×13)' },
};

/**
 * The clock for a paper exam. It keeps real time from the moment it starts, since the phone is locked or put away while
 * writing (the on-screen exam's clock stops with the app). Stopping it fills in the minutes that grading asks for.
 */
function PaperClock({ exam }: { exam: MockExam }) {
  const key = paperClockKey(exam.id);
  const [start, setStart] = useState(() => readDraft<number>(key));
  const [now, setNow] = useState(Date.now);
  const line = useRef<HTMLDivElement>(null);
  // Start and Stop take each other's place, so the focus goes to the line they stand in, which says how the clock stands,
  // and not to the other button: a second press of Enter would undo the first.
  const turn = (to: number | null) => {
    flushSync(() => setStart(to));
    line.current?.focus();
  };
  useEffect(() => {
    if (start === null) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [start]);

  if (start === null)
    return (
      <div ref={line} className="row" role="group" tabIndex={-1} aria-label="Clock, stopped">
        <button type="button" className={btn.secondary} onClick={() => (writeDraft(key, Date.now()), turn(Date.now()))}>
          <Icon name="timer" /> {exam.totalMin === null ? 'Start the clock' : 'Start again'}
        </button>
        {exam.totalMin !== null && <span className="muted">It took {count(exam.totalMin, 'minute')}.</span>}
      </div>
    );

  const used = Math.max(0, now - start);
  const left = exam.timeLimitMin === null ? null : exam.timeLimitMin * 60000 - used;
  return (
    <div ref={line} className="row" role="group" tabIndex={-1} aria-label="Clock, running">
      <strong className="timer" role="timer" aria-label={left === null ? 'Time used' : left > 0 ? 'Time remaining' : 'Time over the limit'}>
        {formatClock(left === null ? used : Math.abs(left))}
      </strong>
      <button
        type="button"
        className={btn.secondary}
        onClick={async () => {
          await updateExam(exam.id, { totalMin: Math.max(1, Math.round(used / 60000)) });
          clearDraft(key);
          turn(null);
        }}
      >
        Stop the clock
      </button>
      <span role="status">{left !== null && left <= 0 && 'Time is up.'}</span>
    </div>
  );
}

/** Prints only the key's page: until the exam is graded, Print leaves the key out, so it cannot be seen by accident. */
function printKey() {
  document.body.classList.add('print-key');
  window.addEventListener('afterprint', () => document.body.classList.remove('print-key'), { once: true });
  window.print();
}

/**
 * A paper exam in three steps: print, answer, scan. Under them, the booklet, answer sheet and optional key, laid out
 * with print CSS (plan §8.3). The browser's own print dialog makes the PDF or sends it to a printer.
 */
export function MockPrint() {
  const { id } = useParams();
  const exam = useExam(id);
  const qmap = useExamQuestions(exam);
  if (exam === null || exam?.deleted) return <ExamNotFound />;
  if (!exam || !qmap) return <Page title="Print exam">{null}</Page>;

  const paper = exam.paper ?? { size: 'a4' as const, columns: 2 as const, large: false, answerKey: true };
  const size = PAGE_SIZE[paper.size];
  const items = exam.itemIds.map((qid, i) => ({ n: i + 1, q: qmap.get(qid) }));
  const graded = exam.status === 'graded';
  const time = exam.timeLimitMin === null ? 'no time limit' : count(Math.round(exam.timeLimitMin), 'minute');

  return (
    <Page title={`Print ${exam.label}`} heading={`${exam.label} on paper`} wide crumbs={[{ to: '/mock', label: 'Mock exams' }]}>
      <style>{`@page { size: ${size.css}; margin: 10mm; @bottom-center { content: "${exam.label}, page " counter(page) " of " counter(pages); font: 9pt sans-serif; } }`}</style>

      <div className="lengths no-print">
        <section className="tile" aria-labelledby="step-print">
          <h2 id="step-print">{graded ? 'Print it again' : '1. Print it'}</h2>
          <p>
            {PARTS[exam.part].name}, {count(items.length, 'item')}, {count(paper.columns, 'column')}
            {paper.large ? ', large print' : ''}. In the print window, set the paper to {size.name} and the margins to Default. Save it as a PDF to print at a shop.
          </p>
          <div className="row">
            <button type="button" className={graded ? btn.secondary : btn.primary} onClick={() => window.print()}>
              <Icon name="printer" /> Print
            </button>
          </div>
        </section>
        {graded ? (
          <section className="tile" aria-labelledby="step-done">
            <h2 id="step-done">Graded</h2>
            <p>This exam is done.{paper.answerKey && ' Its answer key is at the end of the preview.'}</p>
            <div className="row">
              <Link className={btn.primary} to={`/mock/${exam.id}/results`}>
                See results
              </Link>
            </div>
          </section>
        ) : (
          <>
            <section className="tile" aria-labelledby="step-answer">
              <h2 id="step-answer">2. Answer it</h2>
              <p>
                Use a pencil and shade one bubble for each item. {exam.timeLimitMin === null ? 'This exam has no time limit.' : `You have ${time}.`} The clock keeps going when you leave the app.
              </p>
              <PaperClock exam={exam} />
            </section>
            <section className="tile" aria-labelledby="step-scan">
              <h2 id="step-scan">3. Scan the sheet</h2>
              <p>Take a photo of the answer sheet and the app grades it. You can also tap the answers in by hand.</p>
              <div className="row">
                <Link className={btn.secondary} to={`/mock/${exam.id}/entry`}>
                  <Icon name="camera" /> Enter answers
                </Link>
              </div>
            </section>
          </>
        )}
      </div>
      <h2 className="no-print">Preview</h2>

      <div className={`paper${paper.large ? ' large' : ''}`}>
        <section className="page" aria-label="Test booklet">
          <header style={{ marginBottom: '1em' }}>
            <div className="spread">
              <span className="exam-id">{exam.label}</span>
              <span>
                {PARTS[exam.part].name}, {count(items.length, 'item')}, {time}
              </span>
            </div>
            <p style={{ marginTop: '0.5em' }}>
              Choose the best answer for each item. Shade the matching bubble on the answer sheet. Do not write on this booklet.
            </p>
          </header>
          <div className={`items${paper.columns === 2 ? ' cols-2' : ''}`}>
            {items.map(({ n, q }) =>
              q ? (
                <div className="p-item" key={n} lang={q.lang}>
                  <div style={{ whiteSpace: 'pre-wrap' }}>
                    <strong>{n}.</strong> {q.stem}
                  </div>
                  {q.media && <div>[Figure: {q.media.alt}]</div>}
                  <ol>
                    {q.choices.map((c) => (
                      <li key={c.key}>
                        {c.key}. {c.text}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <div className="p-item" key={n}>
                  <strong>{n}.</strong> (removed from its quiz)
                </div>
              ),
            )}
          </div>
        </section>

        <section className="page" aria-label="Answer sheet">
          <div className="spread" style={{ alignItems: 'flex-start' }}>
            <div>
              <h2>Answer sheet</h2>
              <p style={{ marginTop: '0.75em' }}>
                Name <span className="blank-line" />
              </p>
              <p style={{ marginTop: '0.5em' }}>
                Date <span className="blank-line" />
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="exam-id">{exam.label}</div>
              <div>
                {PARTS[exam.part].name}, {count(items.length, 'item')}
              </div>
            </div>
          </div>
          <p style={{ marginTop: '0.75em' }}>Shade one bubble per item, completely. Erase cleanly to change an answer. Keep the black squares clean: the app reads the sheet from them.</p>
          <div className="p-sheet" style={{ width: `${SHEET.w}mm`, height: `${SHEET.h}mm` }}>
            {[...CORNERS, TOP_MARK].map(([x, y]) => (
              <span className="p-mark" key={`${x},${y}`} style={at(x, y)} />
            ))}
            {items.map(({ n }) => (
              <Fragment key={n}>
                <span className="p-num" style={at(numberAt(n).x, numberAt(n).y)}>
                  {n}
                </span>
                {KEYS.map((k, i) => (
                  <span className="p-bubble" key={k} style={at(bubbleAt(n, i).x, bubbleAt(n, i).y)}>
                    {k}
                  </span>
                ))}
              </Fragment>
            ))}
          </div>
        </section>

        {paper.answerKey && (
          <section className={`page${graded ? '' : ' is-hidden-key'}`} aria-label="Answer key">
            <h2>Answer key for {exam.label}</h2>
            <div className="p-key" style={{ margin: '1em 0' }}>
              {items.map(({ n, q }) => (
                <span key={n}>
                  {n}. {q?.answer ?? 'none'}
                </span>
              ))}
            </div>
            <div className="p-expl">
              {items.map(({ n, q }) =>
                q?.explanation ? (
                  <p key={n} lang={q.lang}>
                    <strong>{n}.</strong> {q.explanation}
                  </p>
                ) : null,
              )}
            </div>
          </section>
        )}
      </div>

      {paper.answerKey && !graded && (
        <section className="tile key-cover no-print" aria-labelledby="key-cover">
          <Icon name="eye-closed" />
          <h2 id="key-cover">The answer key is hidden</h2>
          <p>It shows here once the exam is graded. Print leaves it out until then.</p>
          <button type="button" className={btn.quiet} onClick={printKey}>
            Print only the key
          </button>
        </section>
      )}
    </Page>
  );
}
