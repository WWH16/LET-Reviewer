import { useState, type ReactNode } from 'react';
import { ChoiceGroup } from './ChoiceGroup';
import { Stem } from './Stem';
import type { Key, Question } from '../domain/types';

/** One checked item, as it was shown. `chosen` null: left blank or not reached. */
export interface ReviewItem {
  n: number;
  q: Question;
  chosen: Key | null;
  flagged?: boolean;
}

type Filter = 'all' | 'wrong' | 'flagged' | 'blank';
const status = (x: ReviewItem) => (x.chosen === null ? 'blank' : x.chosen === x.q.answer ? 'right' : 'wrong');

/**
 * Item-by-item review, as Moodle's quiz review and the exam banks lay it out: a map of numbered squares
 * coloured by result (sticky beside the items on wide screens, above them on phones) that jumps to any
 * item, the filters, then every item with its choices, the key and the explanation.
 * Mock results and quiz results share it, so both check the same way. With `beside`, the map is a card next to
 * that, and the items take the full width under both.
 */
export function AnswerReview({ items, idPrefix, blankLabel, beside }: { items: ReviewItem[]; idPrefix: string; blankLabel: string; beside?: ReactNode }) {
  const [filter, setFilter] = useState<Filter>('all');
  const count = (f: Filter) => items.filter((x) => (f === 'flagged' ? x.flagged : status(x) === f)).length;
  const shows = (x: ReviewItem) => filter === 'all' || (filter === 'flagged' ? !!x.flagged : status(x) === filter);
  const filters: [Filter, string, number][] = [
    ['all', 'All', items.length],
    ['wrong', 'Wrong', count('wrong')],
    ['flagged', 'Flagged', count('flagged')],
    ['blank', blankLabel, count('blank')],
  ];
  const label = (x: ReviewItem) =>
    `Item ${x.n}, ${status(x) === 'blank' ? blankLabel.toLowerCase() : status(x) === 'right' ? 'correct' : 'wrong'}${x.flagged ? ', flagged' : ''}`;

  // A square for an item the filter hides shows every item first, then moves to it. At once, not smoothly: an item far
  // off has a guessed height until it comes near, so a smooth scroll stops at the wrong one.
  const jump = (x: ReviewItem) => {
    if (!shows(x)) setFilter('all');
    requestAnimationFrame(() => {
      const h = document.getElementById(`${idPrefix}-h-${x.n}`);
      h?.scrollIntoView({ block: 'start' });
      h?.focus({ preventScroll: true });
    });
  };

  const nav = (
    <>
      <h2 id={`${idPrefix}-check`}>Item by item</h2>
      <ol className="qmap" aria-label="Jump to an item">
        {items.map((x) => (
          <li key={x.n}>
            <button type="button" className={`qmap-cell is-${status(x)}${x.flagged ? ' is-flagged' : ''}`} aria-label={label(x)} data-tip={label(x)} onClick={() => jump(x)}>
              {x.n}
            </button>
          </li>
        ))}
      </ol>
      <div className="kn-segmented review-filters" role="group" aria-label="Show">
        {filters
          .filter(([f, , n]) => f === 'all' || n > 0)
          .map(([f, text, n]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {text} <span className="num">{n}</span>
            </button>
          ))}
      </div>
    </>
  );

  return (
    <section className={beside ? 'stack-lg' : 'review'} aria-labelledby={`${idPrefix}-check`}>
      {beside ? (
        <div className="halves">
          {beside}
          <div className="tile">{nav}</div>
        </div>
      ) : (
        <div className="review-nav stack-sm">{nav}</div>
      )}

      <div className="review-items stack-lg">
        {items.filter(shows).map((x) => (
          <article key={x.n} className="tile result-item" aria-labelledby={`${idPrefix}-h-${x.n}`}>
            <h3 id={`${idPrefix}-h-${x.n}`} tabIndex={-1} className="label">
              {label(x)}
            </h3>
            <Stem id={`${idPrefix}-s-${x.n}`} lang={x.q.lang} text={x.q.stem} />
            <ChoiceGroup name={`${idPrefix}-${x.n}`} labelledBy={`${idPrefix}-s-${x.n}`} lang={x.q.lang} choices={x.q.choices} value={x.chosen} locked correct={x.q.answer} />
            <p lang={x.q.lang}>{x.q.explanation || 'No explanation saved.'}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
