import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { scoreTone } from '../../ui/Gauge';
import { useSettings } from '../../db/hooks';
import { PARTS, partsFor } from '../../domain/let-config';
import { btn } from '../../ui/btn';
import { subjectsOf } from '../../domain/subjects';
import { accuracy, count, useQuizzes } from './useQuizzes';

/**
 * Every quiz by part and subject: a strip with the totals, New quiz and Past results, then each part as a
 * table of its subjects with their accuracy, as the subject pages and the histories lay out their rows.
 * Subjects and parts with no quiz stay out.
 */
export function Quizzes() {
  const data = useQuizzes();
  const settings = useSettings();
  if (!data || !settings) return <Page title="Quizzes">{null}</Page>;

  const parts = partsFor(settings.level)
    .map((area) => ({
      area,
      subjects: subjectsOf(area, settings.subjects, data.qmap.values())
        .map((s) => {
          const quizzes = data.quizzes.filter((z) => z.area === area && z.subarea === s.id);
          const ids = quizzes.flatMap((z) => z.questions.map((q) => q.id));
          return { ...s, quizzes, questions: ids.length, acc: accuracy(ids, data.last) };
        })
        .filter((s) => s.quizzes.length > 0),
    }))
    .filter((p) => p.subjects.length > 0);

  if (!parts.length)
    return (
      <Page title="Quizzes">
        <Empty icon="practice" title="No quizzes yet" text="Pick a subject, copy the prompt to Claude, and paste the reply back.">
          <Link className={btn.primary} to="/quizzes/new">
            Make a quiz
          </Link>
        </Empty>
      </Page>
    );

  const total = accuracy(
    data.quizzes.flatMap((z) => z.questions.map((q) => q.id)),
    data.last,
  );

  return (
    <Page title="Quizzes" wide>
      <section className="tile tile-inverse summary-strip" aria-labelledby="qz-sum">
        <div className="stack-sm">
          <h2 id="qz-sum" className="label">
            Your quizzes
          </h2>
          <dl className="stat-row">
            <div>
              <dt>Quizzes</dt>
              <dd className="num">{data.quizzes.length}</dd>
            </div>
            <div>
              <dt>Takes</dt>
              <dd className="num">{data.takes.length}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd className="num">{total.pct === null ? 'None yet' : `${Math.round(total.pct)}%`}</dd>
            </div>
          </dl>
        </div>
        <div className="row summary-actions">
          <Link className={btn.primary} to="/quizzes/new">
            New quiz
          </Link>
          {data.takes.length > 0 && (
            <Link className={btn.secondary} to="/quizzes/results">
              Past results
            </Link>
          )}
        </div>
      </section>

      <div className="bento pairs">
        {parts.map(({ area, subjects }) => (
          <section key={area} className="tile span-3 align-start" aria-labelledby={`qz-${area}`}>
            <h2 id={`qz-${area}`}>
              {PARTS[area].name}
              {area === 'Major' && settings.major ? `: ${settings.major}` : ''}
            </h2>
            <table className="attempts">
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col" className="num">
                    Accuracy
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* A row opens the subject, which has its own New quiz; the strip's New quiz covers the rest. */}
                {subjects.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">
                      <Link to={`/quizzes/${area}/${s.id}`}>{s.name}</Link>
                      <span className="meta">
                        {count(s.quizzes.length, 'quiz')}, {count(s.questions, 'question')}
                      </span>
                    </th>
                    <td className={`num attempts-pct ${s.acc.pct === null ? '' : scoreTone(s.acc.pct)}`}>
                      {s.acc.pct === null ? <span className="meta">Not taken</span> : `${Math.round(s.acc.pct)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </Page>
  );
}
