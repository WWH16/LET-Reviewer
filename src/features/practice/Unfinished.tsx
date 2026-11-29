import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { btn } from '../../ui/btn';
import { ResumeRow, useUnfinished } from './resume';

/** Every quiz and mock she started and has not finished, most recently left first, each ready to continue. */
export function Unfinished() {
  const items = useUnfinished();
  if (!items) return <Page title="Unfinished">{null}</Page>;

  if (!items.length)
    return (
      <Page title="Unfinished">
        <Empty icon="check" title="Nothing unfinished" text="A quiz or mock exam you leave midway shows up here, ready to continue.">
          <Link className={btn.primary} to="/quizzes">
            Take a quiz
          </Link>
          <Link className={btn.secondary} to="/mock">
            Start a mock exam
          </Link>
        </Empty>
      </Page>
    );

  return (
    <Page title="Unfinished" wide>
      <section className="tile" aria-labelledby="uf-list">
        <h2 id="uf-list">Left midway, most recent first</h2>
        <ul className="list">
          {items.map((x, i) => (
            <li key={x.key}>
              <ResumeRow item={x} primary={i === 0} />
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
