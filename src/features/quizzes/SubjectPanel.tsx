import { Link } from 'react-router-dom';
import { btn } from '../../ui/btn';
import { IconTile } from '../../ui/IconTile';
import { count } from '../../domain/words';
import type { SubjectStat, useQuizzes } from './useQuizzes';
import { fmtDate } from '../../domain/dates';
import { ScoreChips } from './ScoreChips';

/** One subject's quizzes: its figures, then every quiz, newest first, with all its scores in the row. */
export function SubjectPanel({ subject: s, takes }: { subject: SubjectStat; takes: NonNullable<ReturnType<typeof useQuizzes>>['takes'] }) {
  return (
    <section className="tile" aria-labelledby="sb-title">
      {/* On a phone the page's title already names the subject. */}
      <h2 id="sb-title" className="wide-title">
        {s.name}
      </h2>
      <dl className="stat-row">
        <div>
          <dt>Quizzes</dt>
          <dd className="num">{s.quizzes.length}</dd>
        </div>
        <div>
          <dt>Questions</dt>
          <dd className="num">{s.questions}</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd className="num">{s.pct === null ? 'None yet' : `${Math.round(s.pct)}%`}</dd>
        </div>
      </dl>
      <ul className="list quiz-rows">
        {s.quizzes.toReversed().map((z) => {
          const mine = takes.filter((t) => t.quizId === z.id);
          return (
            <li key={z.id}>
              {/* The name opens the quiz (its questions, a timed take, removal); Take starts it. */}
              <div className="tiled">
                <IconTile icon="practice" tone="plum" />
                <div>
                  <Link className="row-name" to={`/quiz/${encodeURIComponent(z.id)}`}>
                    {z.name}
                  </Link>
                  <span className="caption">
                    {count(z.questions.length, 'question')} · made {fmtDate(z.createdAt)}
                  </span>
                </div>
              </div>
              {mine.length ? <ScoreChips takes={mine} /> : <span className="caption">Not taken yet</span>}
              <Link className={btn.secondary} to={`/session?mode=quiz&quiz=${encodeURIComponent(z.id)}`} aria-label={`Take ${z.name}`}>
                Take
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
