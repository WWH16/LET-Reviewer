import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router-dom';
import { AnswerReview } from '../../ui/AnswerReview';
import { btn } from '../../ui/btn';
import { scoreTone } from '../../ui/Gauge';
import { Icon } from '../../ui/Icon';
import { formatClock } from '../../domain/dates';
import type { Area, Key, Question } from '../../domain/types';

/** One item of a take, as it was shown. `chosen` null: the take ended before it. */
export interface TakeItem {
  q: Question;
  chosen: Key | null;
}

/**
 * A take's results: a card coloured by the score with only the percentage, the time and what to do next, then the
 * item-by-item review the mock exam uses. The end of a quiz and a past take reopened from history share it.
 * The percentage counts the questions answered; ones the take ended before show in the review as not reached.
 */
export function TakeResults({
  items,
  timeMs,
  limitMs,
  timeUp,
  scoreRef,
  actions,
}: {
  items: TakeItem[];
  timeMs: number;
  limitMs?: number;
  timeUp?: boolean;
  scoreRef?: Ref<HTMLParagraphElement>;
  /** What to do next, at the card's end. */
  actions: ReactNode;
}) {
  const answered = items.filter((x) => x.chosen !== null);
  const correct = answered.filter((x) => x.chosen === x.q.answer).length;
  const pct = answered.length ? (correct / answered.length) * 100 : 0;

  const allowed = Math.round((limitMs ?? 0) / 60000);
  const limit = limitMs ? `${allowed} minute${allowed === 1 ? '' : 's'}` : '';
  return (
    <>
      <section className={`tile score-card ${answered.length ? scoreTone(pct) : 'is-none'}`} aria-labelledby="tr-score">
        <h2 id="tr-score" className="sr-only">
          Your score
        </h2>
        <p ref={scoreRef} tabIndex={-1} className="figure">
          {/* Only a timed quiz can end with no answer. */}
          {answered.length ? (
            <>
              {Math.round(pct)}%<span className="sr-only">, {correct} of {answered.length} right</span>
            </>
          ) : (
            'No answers'
          )}
        </p>
        <p className="score-time">
          <Icon name="timer" />
          <span>
            {timeUp ? (
              `Time is up, ${limit}`
            ) : (
              <>
                <span className="sr-only">Time </span>
                {formatClock(timeMs)}
                {limit && ` of ${limit}`}
              </>
            )}
          </span>
        </p>
        <div className="row">{actions}</div>
      </section>

      <AnswerReview idPrefix="tr" blankLabel="Not reached" items={items.map((x, i) => ({ ...x, n: i + 1 }))} />
    </>
  );
}

/** The buttons on the card: the questions missed first, as on a mock's results, then the whole quiz again, or a new quiz on the same subject. */
export function NextSteps({ retake, practice, missed, area, subarea }: { retake: () => void; practice: () => void; missed: number; area: Area; subarea: string }) {
  return (
    <>
      {missed > 0 && (
        <button type="button" className={btn.primary} onClick={practice}>
          Practice the {missed} missed
        </button>
      )}
      <button type="button" className={missed > 0 ? btn.secondary : btn.primary} onClick={retake}>
        Retake, shuffled
      </button>
      <Link className={btn.quiet} to={`/quizzes/new?area=${area}&sub=${encodeURIComponent(subarea)}`}>
        New quiz
      </Link>
    </>
  );
}
