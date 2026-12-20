import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { btn } from '../../ui/btn';
import { PaperExams, ResumeCards, useUnfinished } from './resume';

/** Every quiz and mock exam started and not finished, latest first, each ready to continue. */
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

  const open = items.filter((x) => !x.printed);
  const paper = items.filter((x) => x.printed);
  return (
    <Page title="Unfinished" wide>
      {open.length > 0 && (
        <section aria-labelledby="uf-open">
          <h2 id="uf-open" className="sr-only">
            Left midway, latest first
          </h2>
          <ResumeCards items={open} primary />
        </section>
      )}
      {paper.length > 0 && <PaperExams items={paper} />}
    </Page>
  );
}
