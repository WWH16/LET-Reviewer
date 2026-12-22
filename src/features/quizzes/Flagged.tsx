import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { btn } from '../../ui/btn';
import { leaveRow } from '../../ui/focus';
import { useAnnounce } from '../../ui/Status';
import { flagQuestion } from '../../db/repo';
import { counts } from '../../domain/quiz';
import { subareaName } from '../../domain/subjects';
import { useQuizzes } from './useQuizzes';

const title = 'Flagged questions';
const crumbs = [{ to: '/quizzes', label: 'Quizzes' }];

/** The questions she flagged in quizzes, latest first: to practice together, open to fix, or unflag (with Undo). */
export function Flagged() {
  const data = useQuizzes();
  const announce = useAnnounce();
  if (!data)
    return (
      <Page title={title} crumbs={crumbs}>
        {null}
      </Page>
    );

  // Flagging saves the question, so its last change is when it was flagged.
  const flagged = [...data.qmap.values()].filter((q) => q.flagged && !q.deleted).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const quizOf = new Map(data.quizzes.flatMap((z) => z.questions.map((q): [string, string] => [q.id, z.name])));

  return (
    <Page
      title={title}
      crumbs={crumbs}
      actions={
        flagged.some(counts) && (
          <Link className={btn.primary} to="/session?mode=flagged">
            Practice them
          </Link>
        )
      }
    >
      {flagged.length ? (
        <section className="tile" aria-label={title}>
          <ul className="list">
            {flagged.map((q) => (
              <li key={q.id} className="work-row">
                <Link className="search-hit" to={`/question/${encodeURIComponent(q.id)}`}>
                  <span className="search-stem" lang={q.lang}>
                    {q.stem}
                  </span>
                  <span className="caption">
                    {subareaName(q.subarea)}
                    {quizOf.has(q.id) ? `, ${quizOf.get(q.id)}` : ', no answer key yet'}
                  </span>
                </Link>
                <button
                  type="button"
                  className={btn.quiet}
                  aria-label={`Unflag: ${q.stem}`}
                  onClick={async (e) => {
                    leaveRow(e.currentTarget);
                    await flagQuestion(q.id, false);
                    announce('Question unflagged', () => flagQuestion(q.id, true));
                  }}
                >
                  Unflag
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <Empty icon="flag" title="No flagged questions" text="In a quiz, the flag at the top keeps a question here, to practice again or fix.">
          <Link className={btn.primary} to="/quizzes">
            Back to Quizzes
          </Link>
        </Empty>
      )}
    </Page>
  );
}
