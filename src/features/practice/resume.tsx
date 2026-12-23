import { Link } from 'react-router-dom';
import { useExams, useMeta } from '../../db/hooks';
import { discardTake, saveExam } from '../../db/repo';
import { PARTS } from '../../domain/let-config';
import { fmtDateTime } from '../../domain/dates';
import { subareaName } from '../../domain/subjects';
import { count } from '../../domain/words';
import type { MockExam, QuizTake } from '../../domain/types';
import { btn } from '../../ui/btn';
import { AsyncButton } from '../../ui/AsyncButton';
import { Gauge } from '../../ui/Gauge';
import { IconTile } from '../../ui/IconTile';
import { leaveRow } from '../../ui/focus';
import { useAnnounce } from '../../ui/Status';
import { useQuizzes } from '../quizzes/useQuizzes';
import { examLink } from '../mock/newExam';

/** A quiz take or mock exam left midway, ready to continue. */
export interface UnfinishedItem {
  key: string;
  kind: 'Quiz' | 'Mock exam';
  name: string;
  to: string;
  answered: number;
  total: number;
  at: string;
  timed?: boolean;
  /** A printed mock waits for its answers to be entered, not continued. */
  printed?: boolean;
  /** The saved take or exam, so Discard can be undone. */
  take?: QuizTake;
  exam?: MockExam;
}

/** Every unfinished quiz take and mock, most recently left first. `undefined` while loading. */
export function useUnfinished(): UnfinishedItem[] | undefined {
  const takes = useMeta<QuizTake[]>('quizTakes', []);
  const exams = useExams();
  const data = useQuizzes();
  if (!takes || !exams || !data) return undefined;
  const quizzes = takes.flatMap((t): UnfinishedItem[] => {
    const z = data.quizzes.find((x) => x.id === t.quizId);
    // Takes from before the app waited for the first answer can have none.
    if (!z || !t.results.length) return [];
    return [
      {
        key: t.id,
        kind: 'Quiz',
        // "Quiz 2: Verb tenses" keeps its number beside it where the name wraps.
        name: `${subareaName(z.subarea)}, ${z.name.replace(' ', '\u00a0')}`,
        to: `/session?mode=quiz&quiz=${encodeURIComponent(t.quizId)}&take=${t.id}`,
        answered: t.results.length,
        total: t.items.length,
        at: t.updatedAt,
        timed: t.timed,
        take: t,
      },
    ];
  });
  const mocks = exams
    .filter((e) => e.status !== 'graded')
    .map((e): UnfinishedItem => {
      const printed = e.status === 'printed';
      return {
        key: e.id,
        kind: 'Mock exam',
        name: `${e.label}, ${PARTS[e.part].name}`,
        to: printed ? `/mock/${e.id}/entry` : examLink(e),
        answered: Object.keys(e.answers).length,
        total: e.itemIds.length,
        at: e.updatedAt,
        printed,
        exam: e,
      };
    });
  return [...quizzes, ...mocks].sort((a, b) => (a.at < b.at ? 1 : -1));
}

/** Takes the item off Unfinished. A quiz's answers so far still count for their subject, but make no quiz score. With undo. */
function Discard({ item }: { item: UnfinishedItem }) {
  const announce = useAnnounce();
  return (
    <AsyncButton
      className={btn.quiet}
      aria-label={`Discard ${item.name}`}
      onClick={async (e) => {
        leaveRow(e.currentTarget);
        const { take, exam } = item;
        if (exam) await saveExam({ ...exam, deleted: true });
        const undo = take ? await discardTake(take) : () => exam && saveExam(exam);
        announce(`${item.kind} discarded`, undo);
      }}
    >
      Discard
    </AsyncButton>
  );
}

/** Quizzes and exams left midway as cards, each with a ring for how far it got. `primary`: the first one is the page's main action. */
export function ResumeCards({ items, primary }: { items: UnfinishedItem[]; primary?: boolean }) {
  return (
    <ul className="list-plain resume-cards">
      {items.map((x, i) => (
        <li key={x.key} className="tile">
          <div className="tiled">
            {x.kind === 'Quiz' ? <IconTile icon="practice" tone="plum" /> : <IconTile icon="mock" tone="olive" />}
            <h3>{x.name}</h3>
          </div>
          <Gauge small pct={x.total ? (x.answered / x.total) * 100 : 0} label="answered" />
          <p className="caption">
            {x.kind}
            {x.timed ? ', timed' : ''}, {x.answered} of {x.total} answered
            <br />
            Left {fmtDateTime(x.at)}
          </p>
          <div className="row">
            <Link className={primary && i === 0 ? btn.primary : btn.secondary} to={x.to} aria-label={`Continue ${x.name}`}>
              Continue
            </Link>
            <Discard item={x} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Printed exams: they wait for their answers, so they ask for those and not to continue. */
export function PaperExams({ items }: { items: UnfinishedItem[] }) {
  return (
    <section className="tile" aria-labelledby="uf-paper">
      <h2 id="uf-paper">Waiting for your paper answers</h2>
      <ul className="list">
        {items.map((x) => (
          <li key={x.key} className="spread">
            <div className="tiled">
              <IconTile icon="printer" tone="olive" />
              <div>
                <p className="setting-name">{x.name}</p>
                <p className="caption">
                  {count(x.total, 'item')}, printed {fmtDateTime(x.at)}
                </p>
              </div>
            </div>
            <div className="row">
              <Link className={btn.secondary} to={x.to} aria-label={`Enter answers for ${x.name}`}>
                Enter answers
              </Link>
              {/* The sheet may be needed again before the answers can be entered. */}
              <Link className={btn.quiet} to={`/mock/${x.key}/print`} aria-label={`Print ${x.name}`}>
                Print
              </Link>
              <Discard item={x} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
