import { Link } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Empty } from '../../ui/Empty';
import { AttemptHistory } from '../../ui/AttemptTable';
import { btn } from '../../ui/btn';
import { useExams, useQuestionMap, useSettings } from '../../db/hooks';
import { PARTS } from '../../domain/let-config';
import { examScore } from '../../domain/scoring';
import { FORMS } from './newExam';

/** Every graded mock exam, newest first, with the totals across them. Each row opens that exam's results. */
export function MockHistory() {
  const exams = useExams();
  const qmap = useQuestionMap();
  const settings = useSettings();
  if (!exams || !qmap || !settings) return <Page title="Mock results">{null}</Page>;

  const graded = exams.filter((e) => e.status === 'graded').map((e) => ({ e, s: examScore(e, qmap) }));
  if (!graded.length)
    return (
      <Page title="Mock results" crumbs={[{ to: '/mock', label: 'Mock exams' }]}>
        <Empty icon="mock" title="No graded exams yet" text="Each mock exam you submit shows here with its score.">
          <Link className={btn.primary} to="/mock">
            Take a mock exam
          </Link>
        </Empty>
      </Page>
    );

  const avg = graded.reduce((sum, x) => sum + x.s.pct, 0) / graded.length;
  const best = Math.max(...graded.map((x) => x.s.pct));

  return (
    <Page title="Mock results" wide crumbs={[{ to: '/mock', label: 'Mock exams' }]}>
      <div className="bento">
        <section className="tile" aria-label="All mock exams">
          <dl className="stat-row">
            <div>
              <dt>Exams</dt>
              <dd className="num">{graded.length}</dd>
            </div>
            <div>
              <dt>Average</dt>
              <dd className="num">{Math.round(avg)}%</dd>
            </div>
            <div>
              <dt>Best</dt>
              <dd className="num">{Math.round(best)}%</dd>
            </div>
          </dl>
        </section>

        <section className="tile" aria-labelledby="mh-list">
          <h2 id="mh-list">Every exam, newest first</h2>
          <AttemptHistory
            nameHead="Exam"
            shortcuts={settings.shortcuts}
            filter={{ label: 'Part', all: 'All parts', groups: [...new Set(graded.map(({ e }) => e.part))].map((p) => [p, PARTS[p].name]) }}
            rows={graded.map(({ e, s }) => ({
              key: e.id,
              to: `/mock/${e.id}/results`,
              name: e.label,
              group: e.part,
              note: `${PARTS[e.part].name} · ${FORMS[e.form]}`,
              at: e.submittedAt ?? e.updatedAt,
              correct: s.correct,
              total: s.total,
              pct: s.pct,
            }))}
          />
        </section>
      </div>
    </Page>
  );
}
