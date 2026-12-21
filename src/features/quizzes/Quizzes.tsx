import { Fragment } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { Icon } from '../../ui/Icon';
import { useSettings } from '../../db/hooks';
import { PARTS, partsFor } from '../../domain/let-config';
import { subareaName } from '../../domain/subjects';
import { btn } from '../../ui/btn';
import { subjectStats, useQuizzes } from './useQuizzes';
import { SubjectPanel } from './SubjectPanel';

/**
 * Every quiz: the subjects on the left, part by part, and the open subject's quizzes on the right. With none
 * picked, the first is open. A phone has room for one at a time, so it lists the subjects, and a subject is
 * the next screen. Subjects and parts with no quiz stay out.
 */
export function Quizzes() {
  const { area = '', sub = '' } = useParams();
  const data = useQuizzes();
  const settings = useSettings();
  const picked = !!sub;
  const title = picked ? `${subareaName(sub)} quizzes` : 'Quizzes';
  if (!data || !settings) return <Page title={title}>{null}</Page>;

  const all = subjectStats(data, settings);
  const open = picked ? all.find((s) => s.area === area && s.id === sub) : all[0];
  const newQuiz = `/quizzes/new${picked ? `?area=${area}&sub=${sub}` : ''}`;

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
        </nav>
        <SubjectPanel subject={open} takes={data.takes} />
      </div>
    </Page>
  );
}
