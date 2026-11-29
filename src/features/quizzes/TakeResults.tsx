import type { ReactNode, Ref } from 'react';
import { AnswerReview } from '../../ui/AnswerReview';
import { formatClock } from '../../domain/dates';
import { PASSING_AVERAGE } from '../../domain/let-config';
import type { Key, Question } from '../../domain/types';

/** One item of a take, as it was shown. `chosen` null: the take ended before it. */
export interface TakeItem {
  q: Question;
  chosen: Key | null;
}

/**
 * A take's results: one summary strip (score, counts, time, the next step), then the item-by-item review the
 * mock exam uses. The end of a quiz and a past take reopened from history share it.
 */
export function TakeResults({
  heading,
  items,
  timeMs,
  limitMs,
  scoreRef,
  actions,
}: {
  heading: string;
  items: TakeItem[];
  timeMs: number;
  limitMs?: number;
  scoreRef?: Ref<HTMLParagraphElement>;
  /** Retake and back, at the strip's end. */
  actions: ReactNode;
}) {
  const answered = items.filter((x) => x.chosen !== null);
  const correct = answered.filter((x) => x.chosen === x.q.answer).length;
  const unreached = items.length - answered.length;
  const pct = answered.length ? (correct / answered.length) * 100 : 0;

  return (
    <>
      <section className="tile tile-inverse summary-strip" aria-labelledby="tr-score">
        <div className="stack-sm">
          <h2 id="tr-score" className="label">
            {heading}
          </h2>
          <p ref={scoreRef} tabIndex={-1} className="score">
            <span className="display">
              {correct}/{answered.length}
            </span>{' '}
            <span className="display-unit">{pct.toFixed(1)}%</span>
          </p>
          <p>
            {correct} right, {answered.length - correct} wrong{unreached > 0 && `, ${unreached} not reached and not scored`}.{' '}
            {pct >= PASSING_AVERAGE ? `At or above ${PASSING_AVERAGE}%, the LET passing average.` : `Below ${PASSING_AVERAGE}%, the LET passing average.`}
          </p>
          <p className="meta">
            Time {formatClock(timeMs)}
            {limitMs ? ` of ${Math.round(limitMs / 60000)} min` : ''}
          </p>
        </div>
        <div className="row summary-actions">{actions}</div>
      </section>

      <AnswerReview idPrefix="tr" blankLabel="Not reached" items={items.map((x, i) => ({ ...x, n: i + 1 }))} />
    </>
  );
}
