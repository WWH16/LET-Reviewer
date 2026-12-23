import { Fragment } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { Icon } from '../../ui/Icon';
import { useSettings } from '../../db/hooks';
import { PARTS, partsFor } from '../../domain/let-config';
import { searchQuestions } from '../../domain/quiz';
import { subareaName } from '../../domain/subjects';
import { btn } from '../../ui/btn';
import { SavedTextField } from '../../ui/SavedTextField';
import { count } from '../../domain/words';
import { subjectStats, useQuizzes } from './useQuizzes';
import { SubjectPanel } from './SubjectPanel';

/** Search results shown at once; a longer list asks for another word. */
const HITS_SHOWN = 50;

/**
 * Every quiz: the subjects on the left, part by part, and the open subject's quizzes on the right. With none
 * picked, the first is open. A phone has room for one at a time, so it lists the subjects, and a subject is
 * the next screen. Subjects and parts with no quiz stay out. A search over every question takes their place while
 * it has words in it; the words ride in the URL, so Back from a question returns to the results.
 */
export function Quizzes() {
  const { area = '', sub = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const data = useQuizzes();
  const settings = useSettings();
  const picked = !!sub;
  const title = picked ? `${subareaName(sub)} quizzes` : 'Quizzes';
  if (!data || !settings) return <Page title={title}>{null}</Page>;

  const all = subjectStats(data, settings);
  const open = picked ? all.find((s) => s.area === area && s.id === sub) : all[0];
  const newQuiz = `/quizzes/new${picked ? `?area=${area}&sub=${sub}` : ''}`;
  const flagged = [...data.qmap.values()].filter((q) => q.flagged && !q.deleted).length;

  if (!open)
    return (
      <Page title={title} crumbs={picked ? [{ to: '/quizzes', label: 'Quizzes' }] : undefined}>
        <Empty
          icon="practice"
          title={picked ? `No ${subareaName(sub)} quizzes yet` : 'No quizzes yet'}
          text="Pick a subject, copy the prompt to Claude, and paste the reply back."
        >
          <Link className={btn.primary} to={newQuiz}>
            Make a quiz
          </Link>
          <Link className={btn.secondary} to="/quizzes/subjects">
            Edit subjects
          </Link>
        </Empty>
      </Page>
    );

  return (
    <Page
      title={title}
      wide
      heading={
        picked ? (
          <>
            <span className="only-wide">Quizzes</span>
            <span className="only-narrow">{open.name}</span>
          </>
        ) : undefined
      }
      crumbs={picked ? [{ to: '/quizzes', label: 'Quizzes' }] : undefined}
      noTrail
      actions={
        <>
          {data.takes.length > 0 && (
            <Link className={btn.secondary} to="/quizzes/results">
              Past results
            </Link>
          )}
          <Link className={btn.primary} to={newQuiz}>
            New quiz
          </Link>
        </>
      }
    >
      <div role="search" className="quiz-search">
        <SavedTextField
          type="search"
          placeholder="Search all questions"
          aria-label="Search all questions"
          value={query}
          onSave={(q) =>
            setParams(
              (p) => {
                if (q) p.set('q', q);
                else p.delete('q');
                return p;
              },
              { replace: true },
            )
          }
        />
      </div>
      {query.trim() ? (
        <SearchResults data={data} parts={partsFor(settings.level)} query={query} />
      ) : (
        <div className={`rail-layout ${picked ? 'shows-panel' : 'shows-rail'}`}>
          <nav className="tile" aria-label="Subjects">
            <ul className="rail">
              {partsFor(settings.level).map((part) => {
                const subjects = all.filter((s) => s.area === part);
                if (!subjects.length) return null;
                return (
                  <Fragment key={part}>
                    <li className="rail-group">
                      {PARTS[part].name}
                      {part === 'Major' && settings.major ? `: ${settings.major}` : ''}
                    </li>
                    {subjects.map((s) => (
                      <li key={s.id}>
                        <Link to={`/quizzes/${part}/${s.id}`} aria-current={s === open || undefined}>
                          {s.name}
                          <span className="num">
                            {s.quizzes.length}
                            <span className="sr-only"> {s.quizzes.length === 1 ? 'quiz' : 'quizzes'}</span>
                            <span className="only-narrow">
                              <Icon name="caret" />
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </Fragment>
                );
              })}
            </ul>
            {/* The list of subjects is edited here, beside the subjects it names. */}
            <Link className={btn.quiet} to="/quizzes/subjects">
              Edit subjects
            </Link>
            {flagged > 0 && (
              <Link className={btn.quiet} to="/quizzes/flagged">
                <Icon name="flag" filled />
                Flagged questions
                <span className="kn-badge">{flagged}</span>
              </Link>
            )}
          </nav>
          <SubjectPanel subject={open} takes={data.takes} />
        </div>
      )}
    </Page>
  );
}

/** Questions in her parts with every word searched for, each leading to its edit screen. */
function SearchResults({ data, parts, query }: { data: NonNullable<ReturnType<typeof useQuizzes>>; parts: readonly string[]; query: string }) {
  const hits = searchQuestions(data.qmap.values(), query).filter((q) => parts.includes(q.area));
  const quizOf = new Map(data.quizzes.flatMap((z) => z.questions.map((q): [string, string] => [q.id, z.name])));
  return (
    <section className="tile" aria-labelledby="search-title">
      <h2 id="search-title" aria-live="polite">
        {hits.length ? `${count(hits.length, 'question')} found` : `No question has “${query.trim()}”`}
      </h2>
      {hits.length > 0 && (
        <ul className="list">
          {hits.slice(0, HITS_SHOWN).map((q) => (
            <li key={q.id}>
              <Link className="search-hit" to={`/question/${encodeURIComponent(q.id)}`}>
                <span className="search-stem" lang={q.lang}>
                  {q.stem}
                </span>
                <span className="caption">
                  {subareaName(q.subarea)}
                  {quizOf.has(q.id) ? `, ${quizOf.get(q.id)}` : ', no answer key yet'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {hits.length > HITS_SHOWN && <p className="caption">The first {HITS_SHOWN} are shown. Add a word to narrow them down.</p>}
    </section>
  );
}
