import { nowIso, uuid } from '../../db/repo';
import { choiceOrder } from '../../domain/choices';
import { examLabel } from '../../domain/ids';
import { timeLimit } from '../../domain/let-config';
import type { Area, MockExam, Question, Settings } from '../../domain/types';

/** How an exam is taken, in words. */
export const FORMS: Record<MockExam['form'], string> = { digital: 'on screen', printed: 'printed' };

/** A new mock, digital or printed, with each item's choices in a fresh shuffled order. Not saved yet. */
export function newExam(o: {
  part: Area;
  form: MockExam['form'];
  itemIds: string[];
  qmap: ReadonlyMap<string, Question>;
  subjects: string[];
  paper: MockExam['paper'];
  settings: Settings;
  labels: readonly string[];
  /** Minutes set for this mock (null: no timer). Absent: the LET's own time for its length. */
  timeLimitMin?: number | null;
}): MockExam {
  const n = o.itemIds.length;
  const now = nowIso();
  return {
    id: uuid(),
    label: examLabel(o.part, new Date(), o.labels),
    form: o.form,
    part: o.part,
    itemIds: o.itemIds,
    orders: o.itemIds.map((id) => choiceOrder(o.qmap.get(id)!)),
    subjects: o.subjects,
    timeLimitMin: o.timeLimitMin !== undefined ? o.timeLimitMin : timeLimit(o.part, 'real', n),
    paper: o.form === 'printed' ? o.paper : null,
    answers: {},
    answeredAt: {},
    flags: [],
    status: o.form === 'digital' ? 'in-progress' : 'printed',
    createdAt: now,
    elapsedMs: 0,
    submittedAt: null,
    totalMin: null,
    updatedAt: now,
    deleted: false,
  };
}

/** Where an exam continues: its results, its print page, or the exam itself. */
export function examLink(e: MockExam) {
  if (e.status === 'graded') return `/mock/${e.id}/results`;
  if (e.form === 'printed') return `/mock/${e.id}/print`;
  return `/mock/${e.id}`;
}

/** Where this device keeps the start time of a paper exam's clock. */
export const paperClockKey = (examId: string) => `paper-clock:${examId}`;
