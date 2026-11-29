import { Link } from 'react-router-dom';
import { scoreTone } from './Gauge';
import { fmtDateTime } from '../domain/dates';

export interface AttemptRow {
  key: string;
  /** Where the row's name links: that attempt's results. */
  to: string;
  name: string;
  /** Shown under the name, after the date. */
  note?: string;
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
    <table className="attempts">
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
              <span className="meta">
                {fmtDateTime(r.at)}
                {r.note ? `, ${r.note}` : ''}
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
  );
}
