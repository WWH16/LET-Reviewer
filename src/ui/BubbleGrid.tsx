import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { KEYS, type Key } from '../domain/types';

interface Props {
  label: string;
  count: number;
  /** Item number (1-based, as a string) to the shaded key. `null` = left blank on purpose. */
  answers: Record<string, string | null | undefined>;
  onSelect: (item: number, key: Key | null) => void;
  flags?: readonly number[];
  /** Items a scan could not read: marked until they get an answer. */
  unsure?: readonly number[];
  current?: number;
  /** Makes each number a button that goes to its item. The left arrow reaches it from A. */
  onJump?: (item: number) => void;
  /** Adds a "Blank" target per row (tap entry). */
  withBlank?: boolean;
  className?: string;
}

/**
 * The bubble answer sheet. It is one Tab stop: arrow keys move between bubbles,
 * Home and End jump to the first and last item (a11y C7, plan §8.7).
 */
// A live query hands over new `answers` and `flags` objects on every save, the clock's 5-second
// save included, so the sheet compares their contents and re-renders only when a bubble changes.
function sameProps(a: Props, b: Props) {
  const keys = Object.keys(a.answers);
  return (
    a.label === b.label &&
    a.count === b.count &&
    a.current === b.current &&
    a.withBlank === b.withBlank &&
    a.className === b.className &&
    a.onSelect === b.onSelect &&
    keys.length === Object.keys(b.answers).length &&
    keys.every((k) => a.answers[k] === b.answers[k]) &&
    String(a.flags) === String(b.flags) &&
    String(a.unsure) === String(b.unsure)
  );
}

export const BubbleGrid = memo(function BubbleGrid({ label, count, answers, onSelect, flags, unsure, current, onJump, withBlank, className }: Props) {
  const cols: readonly (Key | null)[] = withBlank ? [...KEYS, null] : KEYS;
  const [pos, setPos] = useState({ row: (current ?? 1) - 1, col: 0 });
  const root = useRef<HTMLDivElement>(null);
  const flagSet = new Set(flags);

  // Inside a sheet that scrolls on its own, the current item's row stays in sight.
  useEffect(() => {
    const el = root.current?.querySelector<HTMLElement>(`[data-item="${current}"]`);
    const box = el?.closest<HTMLElement>('.sheet');
    if (!el || !box || box.scrollHeight <= box.clientHeight) return;
    const at = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (at < 0 || at > box.clientHeight - el.offsetHeight) box.scrollTop += at - box.clientHeight / 2;
  }, [current]);

  const first = onJump ? -1 : 0;
  const row = Math.min(pos.row, count - 1);
  const move = (r: number, c: number) => {
    const next = { row: Math.max(0, Math.min(count - 1, r)), col: Math.max(first, Math.min(cols.length - 1, c)) };
    setPos(next);
    root.current?.querySelector<HTMLElement>(`[data-cell="${next.row}-${next.col}"]`)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const map: Record<string, () => void> = {
      ArrowRight: () => move(row, pos.col + 1),
      ArrowLeft: () => move(row, pos.col - 1),
      ArrowDown: () => move(row + 1, pos.col),
      ArrowUp: () => move(row - 1, pos.col),
      Home: () => move(0, pos.col),
      End: () => move(count - 1, pos.col),
    };
    const f = map[e.key];
    if (f) {
      e.preventDefault();
      f();
    }
  };

  return (
    <div ref={root} role="group" aria-label={label} className={className ?? 'bubbles'} onKeyDown={onKeyDown}>
      {Array.from({ length: count }, (_, r) => {
        const n = r + 1;
        const value = answers[String(n)];
        const cls = ['bubble-row', current === n && 'is-current', flagSet.has(n) && 'is-flagged', unsure?.includes(n) && 'is-unsure'].filter(Boolean).join(' ');
        return (
          <div className={cls} key={n} data-item={n}>
            {onJump ? (
              <button
                type="button"
                className="num bubble-jump"
                data-cell={`${r}--1`}
                tabIndex={r === row && pos.col === -1 ? 0 : -1}
                aria-label={`Go to item ${n}`}
                onFocus={() => setPos({ row: r, col: -1 })}
                onClick={() => onJump(n)}
              >
                {n}
              </button>
            ) : (
              <span className="num" aria-hidden="true">
                {n}
              </span>
            )}
            {cols.map((k, c) => (
              <button
                key={k ?? 'blank'}
                type="button"
                className={k ? 'bubble' : 'bubble bubble-blank'}
                data-cell={`${r}-${c}`}
                tabIndex={r === row && c === pos.col ? 0 : -1}
                aria-pressed={k ? value === k : value === null}
                aria-label={`Item ${n}, ${k ?? 'blank'}${flagSet.has(n) ? ', flagged' : ''}${unsure?.includes(n) ? ', not clear' : ''}`}
                onFocus={() => setPos({ row: r, col: c })}
                onClick={() => onSelect(n, k)}
              >
                {k ?? 'Blank'}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}, sameProps);
