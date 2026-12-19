import { Link } from 'react-router-dom';
import { useExams, useMeta } from '../../db/hooks';
import { dropTake, saveTake } from '../../db/repo';
import { PARTS } from '../../domain/let-config';
import { fmtDateTime } from '../../domain/dates';
import { subareaName } from '../../domain/subjects';
import type { QuizTake } from '../../domain/types';
import { btn } from '../../ui/btn';
import { AsyncButton } from '../../ui/AsyncButton';
import { useAnnounce } from '../../ui/Status';
import { useQuizzes } from '../quizzes/useQuizzes';
import { examLink } from '../mock/newExam';

/** A quiz take or mock exam she left midway, ready to continue. */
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
  /** The saved take, so Discard can be undone. */
  take?: QuizTake;
}

/** Every unfinished quiz take and mock, most recently left first. `undefined` while loading. */
export function useUnfinished(): UnfinishedItem[] | undefined {
  const takes = useMeta<QuizTake[]>('quizTakes', []);
  const exams = useExams();
  const data = useQuizzes();
  if (!takes || !exams || !data) return undefined;
  const quizzes = takes.flatMap((t): UnfinishedItem[] => {
    const z = data.quizzes.find((x) => x.id === t.quizId);
    if (!z) return [];
    return [
      {
        key: t.id,
        kind: 'Quiz',
        name: `${subareaName(z.subarea)}, ${z.name}`,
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
      };
    });
  return [...quizzes, ...mocks].sort((a, b) => (a.at < b.at ? 1 : -1));
}

/**
 * One unfinished item as a resume row, as Coursera's and YouTube's "continue" rows show it: what it is, how far
 * she got as a bar, when she left it, and Continue. A quiz can also be discarded, with undo.
 */
export function ResumeRow({ item, primary }: { item: UnfinishedItem; primary?: boolean }) {
  const announce = useAnnounce();
  const cta = item.printed ? 'Enter answers' : 'Continue';
  return (
    <div className="resume-row">
      <div className="resume-text stack-sm">
        <Link className="resume-name" to={item.to}>
          {item.name}
        </Link>
        {item.printed ? (
          <span className="caption">
            {item.kind} · printed · enter the answers from the sheet to grade it
          </span>
        ) : (
          <span className="kn-progress">
            <progress value={item.answered} max={item.total} aria-label={`Progress in ${item.name}`} />
            {item.answered} of {item.total} answered
          </span>
        )}
        <span className="caption">
          {item.printed ? '' : `${item.kind} · `}
          {item.timed ? 'timed · ' : ''}left {fmtDateTime(item.at)}
        </span>
      </div>
      <div className="row">
        {/* A printed mock may need its sheet again before the answers can be entered. */}
        {item.printed && (
          <Link className={btn.secondary} to={`/mock/${item.key}/print`} aria-label={`Print ${item.name}`}>
            Print
          </Link>
        )}
        <Link className={primary ? btn.primary : btn.secondary} to={item.to} aria-label={`${cta} ${item.name}`}>
          {cta}
        </Link>
        {item.take && (
          <AsyncButton
            className={btn.quiet}
            aria-label={`Discard ${item.name}`}
            onClick={async () => {
              const t = item.take!;
              await dropTake(t.id);
              // Her answers so far are already saved; only the place in the quiz goes.
              announce('Quiz progress discarded', () => saveTake(t));
            }}
          >
            Discard
          </AsyncButton>
        )}
      </div>
    </div>
  );
}
