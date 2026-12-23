import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { btn } from './btn';
import { Select } from './Select';
import { scoreTone } from './Gauge';
import { fmtDateTime } from '../domain/dates';

export interface AttemptRow {
  key: string;
  /** Where the row's name links: that attempt's results. */
  to: string;
  name: string;
  /** Shown under the name, after the date. */
  note?: string;
  /** What the list's filter matches, such as the part. */
  group?: string;
  at: string;
  correct: number;
  total: number;
  pct: number;
}

/**
 * Past attempts as a table, newest first, as Moodle's "previous attempts" and the exam banks' test lists
 * show them: what and when, how many right, the score. The name opens that attempt's results.
 */
export function AttemptTable({ rows, nameHead }: { rows: AttemptRow[]; nameHead: string }) {
  return (
    <div className="attempts">
      <table>
        <thead>
          <tr>
            <th scope="col">{nameHead}</th>
            <th scope="col" className="num">
              Right
            </th>
            <th scope="col" className="num">
              Score
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                <Link to={r.to}>{r.name}</Link>
                <span className="caption">
                  {fmtDateTime(r.at)}
                  {r.note ? ` · ${r.note}` : ''}
                </span>
              </th>
              <td className="num">
                {r.correct} / {r.total}
              </td>
              <td className={`num attempts-pct ${scoreTone(r.pct)}`}>{Math.round(r.pct)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PAGE = 20;

/**
 * A history page's list: a search over the names and notes (`/` jumps to it, with `shortcuts`), the table, and the pages under it.
 * The pager is always there, so its place never moves; Previous and Next are off at the ends.
 */
export function AttemptHistory({
  rows,
  nameHead,
  filter,
  shortcuts,
}: {
  rows: AttemptRow[];
  nameHead: string;
  /** The Single-key shortcuts setting. */
  shortcuts: boolean;
  /** The one filter: its label, the word for no filter, and the groups as [value, name]. Shown with two groups or more. */
  filter?: { label: string; all: string; groups: [string, string][] };
}) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!shortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      field.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shortcuts]);

  const words = query.trim().toLowerCase();
  const found = rows.filter(
    (r) => (!group || r.group === group) && (!words || `${r.name} ${r.note ?? ''}`.toLowerCase().includes(words)),
  );
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const at = Math.min(page, pages - 1);

  return (
    <div className="stack">
      <div className="history-tools">
        <div className="kn-field">
          <label htmlFor={`${id}-q`}>Search</label>
          <input
            ref={field}
            id={`${id}-q`}
            className="kn-input"
            type="search"
            aria-keyshortcuts={shortcuts ? '/' : undefined}
            value={query}
            onChange={(e) => (setQuery(e.target.value), setPage(0))}
          />
        </div>
        {filter && filter.groups.length > 1 && (
          <div className="kn-field">
            <label htmlFor={`${id}-f`}>{filter.label}</label>
            <Select id={`${id}-f`} value={group} onChange={(v) => (setGroup(v), setPage(0))}>
              <option value="">{filter.all}</option>
              {filter.groups.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      {found.length > 0 && <AttemptTable rows={found.slice(at * PAGE, at * PAGE + PAGE)} nameHead={nameHead} />}
      {/* Empty, it is only hidden from sight: a screen reader must already know the region when the line lands in it. */}
      <div role="status" className={found.length ? 'sr-only' : undefined}>
        {!found.length && (
          <p className="muted">
            {query.trim() ? `Nothing matches “${query.trim()}”${group ? ' in this part' : ''}.` : 'Nothing in this part.'}{' '}
            <button type="button" className="kn-text-button" onClick={() => (setQuery(''), setGroup(''), field.current?.focus())}>
              Clear search and filter
            </button>
          </p>
        )}
      </div>
      <nav className="spread" aria-label="Pages">
        {/* Not `disabled` on the first and last page, which would drop the focus as she gets there. */}
        <button type="button" className={btn.quiet} aria-disabled={at === 0} onClick={() => setPage(Math.max(0, at - 1))}>
          Previous
        </button>
        <span className="caption" aria-live="polite">
          Page {at + 1} of {pages}
        </span>
        <button type="button" className={btn.quiet} aria-disabled={at >= pages - 1} onClick={() => setPage(Math.min(pages - 1, at + 1))}>
          Next
        </button>
      </nav>
    </div>
  );
}
