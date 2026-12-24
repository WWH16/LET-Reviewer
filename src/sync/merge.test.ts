import { describe, expect, it } from 'vitest';
import { applyPulled, fits, MAX_ROW_CHARS, toPush, type LocalIndex, type Records, type Row } from './merge';
import { DEFAULT_SETTINGS } from '../domain/types';
import { attempt, exam, question } from './testRecords';

const T = (h: string) => `2026-11-17T${h}:00.000Z`;
const row = (collection: Row['collection'], data: { id: string; deleted?: boolean }, updated_at = T('12:00')): Row => ({
  collection,
  id: data.id,
  data,
  deleted: !!data.deleted,
  updated_at,
});
const index = (over: Partial<LocalIndex> = {}): LocalIndex => ({ questions: new Map(), mockExams: new Map(), settings: null, attempts: new Map(), ...over });
const records = (over: Partial<Records> = {}): Records => ({ questions: [], mockExams: [], settings: null, attempts: [], ...over });

describe('applyPulled', () => {
  it('takes a pulled record the device does not have', () => {
    const out = applyPulled([row('questions', question('q1', T('10:00'))), row('mockExams', exam('e1', T('10:00')))], index());
    expect(out.questions.map((q) => q.id)).toEqual(['q1']);
    expect(out.mockExams.map((e) => e.id)).toEqual(['e1']);
  });
  it('takes a pulled record newer than the local one', () => {
    const out = applyPulled([row('questions', question('q1', T('11:00')))], index({ questions: new Map([['q1', T('10:00')]]) }));
    expect(out.questions).toHaveLength(1);
  });
  it('keeps the local record when it is newer', () => {
    const out = applyPulled([row('questions', question('q1', T('09:00')))], index({ questions: new Map([['q1', T('10:00')]]) }));
    expect(out.questions).toEqual([]);
  });
  it('keeps the local record on a tie', () => {
    const out = applyPulled([row('questions', question('q1', T('10:00')))], index({ questions: new Map([['q1', T('10:00')]]) }));
    expect(out.questions).toEqual([]);
  });
  it('carries a remote removal', () => {
    const out = applyPulled([row('questions', question('q1', T('11:00'), { deleted: true }))], index({ questions: new Map([['q1', T('10:00')]]) }));
    expect(out.questions[0].deleted).toBe(true);
  });
  it('adds only attempts the device lacks', () => {
    const out = applyPulled([row('attempts', attempt('a1', T('10:00'))), row('attempts', attempt('a2', T('10:01')))], index({ attempts: new Map([['a1', T('10:00')]]) }));
    expect(out.attempts.map((a) => a.id)).toEqual(['a2']);
  });
  // Discarding a quiz makes its answers practice. On another device they would stay a past result for good.
  it('takes an answer changed since, and keeps the one changed here', () => {
    const discarded = attempt('a1', T('10:00'), { mode: 'review', updatedAt: T('11:00') });
    expect(applyPulled([row('attempts', discarded)], index({ attempts: new Map([['a1', T('10:00')]]) })).attempts).toEqual([discarded]);
    expect(applyPulled([row('attempts', attempt('a1', T('10:00')))], index({ attempts: new Map([['a1', T('11:00')]]) })).attempts).toEqual([]);
  });
  it('merges settings with those on the device, and leaves them alone when it has nothing to add', () => {
    const local = { ...DEFAULT_SETTINGS, updatedAt: T('10:00') };
    const remote = { ...local, name: 'Sam', updatedAt: T('11:00') };
    expect(applyPulled([row('settings', remote)], index({ settings: local })).settings).toEqual(remote);
    expect(applyPulled([row('settings', local)], index({ settings: remote })).settings).toBeNull();
    const here = { ...local, timer: 'off' as const, updatedAt: T('12:00'), changedAt: { timer: T('12:00') } };
    expect(applyPulled([row('settings', remote)], index({ settings: here }), T('13:00')).settings).toMatchObject({ name: 'Sam', timer: 'off', updatedAt: T('13:00') });
  });
  it('uses the newest when a record is pulled twice', () => {
    const out = applyPulled([row('questions', question('q1', T('10:00'), { stem: 'old' })), row('questions', question('q1', T('11:00'), { stem: 'new' }))], index());
    expect(out.questions.map((q) => q.stem)).toEqual(['new']);
  });
  // Any of these would be stored and then break each screen that reads it.
  it('leaves out what it cannot read, and takes the rest', () => {
    const q = question('q1', T('10:00'));
    const rows: Row[] = [
      { ...row('questions', q), collection: 'cards' as Row['collection'] },
      { ...row('questions', q), id: 'other' },
      { ...row('questions', q), id: 'empty', data: null },
      row('questions', { ...question('no-choices', T('10:00')), choices: undefined } as object as typeof q),
      row('questions', question('no-date', 'yesterday')),
      row('attempts', { ...attempt('e', T('10:00')), chosen: 'E' } as object as typeof q),
      row('mockExams', { id: 'm1' }),
      row('settings', { ...DEFAULT_SETTINGS, timer: 90 } as object as typeof q),
      row('questions', q),
    ];
    const { skipped, ...taken } = applyPulled(rows, index());
    expect(taken).toEqual(records({ questions: [q] }));
    expect(skipped).toEqual(['cards/q1', 'questions/other', 'questions/empty', 'questions/no-choices', 'questions/no-date', 'attempts/e', 'mockExams/m1', 'settings/settings']);
  });
  it('gives a question from an app that has not updated yet its quiz', () => {
    const { quizId: _, ...old } = question('q1', T('10:00'));
    const out = applyPulled([row('questions', { ...old, importBatchId: 'sample' } as object as typeof old)], index());
    expect(out.questions[0].quizId).toBe('quiz-sample~english');
  });
});

describe('toPush', () => {
  it('pushes only what changed after the cursor', () => {
    const all = records({ questions: [question('old', T('09:00')), question('same', T('10:00')), question('new', T('10:01'))] });
    expect(toPush(all, T('10:00')).map((r) => r.id)).toEqual(['new']);
  });
  it('pushes attempts by their `at`, or by the date they were changed', () => {
    const changed = attempt('a0', T('08:00'), { mode: 'review', updatedAt: T('10:30') });
    const all = records({ attempts: [changed, attempt('a1', T('09:00')), attempt('a2', T('11:00'))] });
    expect(toPush(all, T('10:00'))).toEqual([
      { collection: 'attempts', id: 'a0', data: changed, deleted: false },
      { collection: 'attempts', id: 'a2', data: all.attempts[2], deleted: false },
    ]);
  });
  it('never pushes sample answers', () => {
    expect(toPush(records({ attempts: [attempt('demo-3', T('11:00'))] }), T('10:00'))).toEqual([]);
  });
  it('sets row.deleted from the record', () => {
    const rows = toPush(records({ questions: [question('q1', T('11:00'), { deleted: true })], mockExams: [exam('e1', T('11:00'))] }), T('10:00'));
    expect(rows.map((r) => [r.collection, r.deleted])).toEqual([
      ['questions', true],
      ['mockExams', false],
    ]);
  });
  it('tells a record too big for the server', () => {
    const all = records({ questions: [question('huge', T('11:00'), { stem: 'x'.repeat(MAX_ROW_CHARS) }), question('fine', T('11:00'))] });
    expect(toPush(all, T('10:00')).map(fits)).toEqual([false, true]);
  });
  // Both come with pasted text, and one of them made the server refuse the whole batch.
  it('leaves out what the server cannot store: a NUL, and half an emoji', () => {
    const q = question('q1', T('11:00'), { stem: 'a\0b \ud83d', choices: [{ key: 'A', text: 'whole 😀' }] });
    expect(toPush(records({ questions: [q] }), T('10:00'))[0].data).toEqual({ ...q, stem: 'ab ' });
  });
  it('settings push under id "settings"', () => {
    const settings = { ...DEFAULT_SETTINGS, updatedAt: T('11:00') };
    expect(toPush(records({ settings }), T('10:00'))).toEqual([{ collection: 'settings', id: 'settings', data: settings, deleted: false }]);
    expect(toPush(records({ settings: DEFAULT_SETTINGS }), T('10:00'))).toEqual([]);
  });
});
