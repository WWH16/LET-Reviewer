import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BATCH, PAGE, refusal, Refused, runSync, type Remote, type Store } from './run';
import { EMPTY_STATE, EPOCH, type SyncState } from './trigger';
import { applyPulled, MAX_ROW_CHARS, type PushRow, type Records, type Row } from './merge';
import { attempt as att, question as q } from './testRecords';
import { dated } from '../domain/settings';
import { DEFAULT_SETTINGS, settingsAfterErase, type Settings } from '../domain/types';

const stamp = (n: number) => new Date(Date.UTC(2026, 10, 17) + n * 1000).toISOString();

/** A server in memory: stamps each pushed row with a rising time, as the trigger does. It takes no batch with a record named `bad`. */
function fakeRemote(seed: Row[] = []) {
  const rows = new Map<string, Row>(seed.map((r) => [`${r.collection}/${r.id}`, r]));
  let clock = 100_000;
  const calls = { pull: 0, push: [] as number[] };
  let failPush = 0;
  const remote: Remote = {
    async pull(after, limit) {
      calls.pull++;
      return [...rows.values()]
        .filter((r) => r.updated_at > after.at || (r.updated_at === after.at && r.id > after.id))
        .sort((a, b) => (a.updated_at < b.updated_at ? -1 : a.updated_at > b.updated_at ? 1 : a.id < b.id ? -1 : 1))
        .slice(0, limit);
    },
    async push(batch: PushRow[]) {
      if (failPush-- > 0) throw new Error('network down');
      if (batch.some((r) => r.id.startsWith('bad'))) throw new Refused('unsupported Unicode escape sequence');
      calls.push.push(batch.length);
      for (const r of batch) rows.set(`${r.collection}/${r.id}`, { ...r, updated_at: stamp(clock++) });
    },
    settings: async () => rows.get('settings/settings') ?? null,
  };
  return { remote, rows, calls, failNextPush: (n = 1) => (failPush = n) };
}

function fakeStore(initial: Partial<Records> = {}, state: Partial<SyncState> = {}, restoredAt?: string) {
  const data: Records = { questions: [], mockExams: [], settings: null, attempts: [], ...initial };
  let s: SyncState = { ...EMPTY_STATE, ...state };
  const store: Store = {
    getState: async () => s,
    setState: async (patch) => void (s = { ...s, ...patch }),
    restoredAt: async () => restoredAt,
    apply: async (rows) => {
      const r = applyPulled(rows, {
        questions: new Map(data.questions.map((x) => [x.id, x.updatedAt])),
        mockExams: new Map(data.mockExams.map((x) => [x.id, x.updatedAt])),
        settings: data.settings,
        attempts: new Map(data.attempts.map((a) => [a.id, a.updatedAt ?? a.at])),
      }, now());
      for (const x of r.questions) data.questions = [...data.questions.filter((y) => y.id !== x.id), x];
      for (const x of r.mockExams) data.mockExams = [...data.mockExams.filter((y) => y.id !== x.id), x];
      if (r.settings) data.settings = r.settings;
      for (const x of r.attempts) data.attempts = [...data.attempts.filter((y) => y.id !== x.id), x];
      return r;
    },
    changed: async () => ({ ...data }),
    clear: async () => void (data.questions = data.mockExams = data.attempts = []),
  };
  return { store, data, state: () => s };
}

const remoteRow = (id: string, n: number): Row => ({ collection: 'questions', id, data: q(id, stamp(n)), deleted: false, updated_at: stamp(n) });
const now = () => stamp(500_000);
beforeEach(() => void vi.spyOn(console, 'warn').mockClear().mockImplementation(() => {}));

// Only a refusal of what a record holds is worth looking for the record. Anything else fails for all of them.
it.each([
  ['22P05', 400, true], // a NUL
  ['22P02', 400, true], // half an emoji
  ['23514', 400, true], // over 64 KB, or an id over 200 characters
  ['', 413, true], // the batch as a whole
  ['P0001', 400, false], // this account is full
  ['23503', 409, false], // the account is gone
  ['42501', 401, false],
  ['57014', 500, false],
  ['', 0, false], // no network
])('tells a refused record (%s, %i): %s', (code, status, refused) => {
  expect(refusal('why', code, status) instanceof Refused).toBe(refused);
});

describe('runSync', () => {
  it('pulls then pushes and moves both cursors', async () => {
    const r = fakeRemote([remoteRow('remote', 1)]);
    const s = fakeStore({ questions: [q('local', stamp(2))] });
    expect(await runSync(r.remote, s.store, 'A', now)).toBe(true);
    expect(s.data.questions.map((x) => x.id).sort()).toEqual(['local', 'remote']);
    expect([...r.rows.keys()].sort()).toEqual(['questions/local', 'questions/remote']);
    expect(s.state()).toMatchObject({ userId: 'A', pulledAt: stamp(1), pulledId: 'remote', pushedAt: now(), lastSyncAt: now(), lastError: null });
  });

  it('pages through more than one page', async () => {
    const r = fakeRemote(Array.from({ length: 2500 }, (_, i) => remoteRow(`q${String(i).padStart(4, '0')}`, i)));
    const s = fakeStore();
    await runSync(r.remote, s.store, 'A', now);
    expect(s.data.questions).toHaveLength(2500);
    expect(r.calls.pull).toBe(3);
  });

  it('does not skip rows sharing updated_at across a page edge', async () => {
    const seed = Array.from({ length: PAGE + 2 }, (_, i) => remoteRow(`q${String(i).padStart(4, '0')}`, i >= PAGE - 2 ? PAGE : i));
    const r = fakeRemote(seed);
    const s = fakeStore();
    await runSync(r.remote, s.store, 'A', now);
    expect(s.data.questions).toHaveLength(PAGE + 2);
  });

  it('pushes in batches of 500', async () => {
    const r = fakeRemote();
    const s = fakeStore({ attempts: Array.from({ length: 1200 }, (_, i) => att(`a${i}`, stamp(i + 1))) });
    await runSync(r.remote, s.store, 'A', now);
    expect(BATCH).toBe(500);
    expect(r.calls.push).toEqual([500, 500, 200]);
  });

  it('leaves the push cursor unchanged when push fails', async () => {
    const r = fakeRemote([remoteRow('remote', 1)]);
    const s = fakeStore({ questions: [q('local', stamp(2))] });
    r.failNextPush();
    expect(await runSync(r.remote, s.store, 'A', now)).toBe(false);
    expect(s.state()).toMatchObject({ pushedAt: EPOCH, pulledAt: stamp(1), lastSyncAt: null });
    expect(s.state().lastError).toMatch(/network down/);
  });

  it('keeps a record the server refuses on this device and sends the rest', async () => {
    const r = fakeRemote();
    const s = fakeStore({ questions: [...Array.from({ length: 40 }, (_, i) => q(`q${i}`, stamp(i + 1))), q('bad', stamp(50)), q('last', stamp(51))] });
    expect(await runSync(r.remote, s.store, 'A', now)).toBe(true);
    expect(r.rows.size).toBe(41);
    expect(s.state()).toMatchObject({ refused: ['questions/bad'], pushedAt: now(), lastError: null });
    expect(console.warn).toHaveBeenCalledWith('Not saved to the account: questions/bad. unsupported Unicode escape sequence');
  });

  it('counts a record too big for the server the same way, and forgets one that went up or was removed', async () => {
    const r = fakeRemote();
    const s = fakeStore({ questions: [{ ...q('huge', stamp(1)), stem: 'x'.repeat(MAX_ROW_CHARS) }, q('bad1', stamp(1)), q('bad2', stamp(1))] });
    await runSync(r.remote, s.store, 'A', now);
    expect(s.state().refused!.sort()).toEqual(['questions/bad1', 'questions/bad2', 'questions/huge']);
    s.data.questions = [q('huge', stamp(600_000)), { ...q('bad1', stamp(600_000)), deleted: true }];
    await runSync(r.remote, s.store, 'A', () => stamp(700_000));
    expect(s.state().refused).toEqual(['questions/bad2']);
  });

  it('finishes an interrupted run on the next call', async () => {
    const r = fakeRemote();
    const s = fakeStore({ attempts: Array.from({ length: 700 }, (_, i) => att(`a${i}`, stamp(i + 1))) });
    r.failNextPush();
    await runSync(r.remote, s.store, 'A', now);
    expect(await runSync(r.remote, s.store, 'A', now)).toBe(true);
    expect(r.rows.size).toBe(700);
    expect(s.data.attempts).toHaveLength(700);
  });

  // The restored records are old by date but may be new to the account, and what came after the backup is only there.
  it('starts over from the beginning once after a restore', async () => {
    const r = fakeRemote([remoteRow('later', 1)]);
    const s = fakeStore({ attempts: [att('a1', stamp(2))] }, { userId: 'A', pulledAt: stamp(9), pulledId: 'x', pushedAt: stamp(9) }, stamp(10));
    await runSync(r.remote, s.store, 'A', now);
    expect(s.data.questions.map((x) => x.id)).toEqual(['later']);
    expect([...r.rows.keys()].sort()).toEqual(['attempts/a1', 'questions/later']);
    await runSync(r.remote, s.store, 'A', now);
    expect(r.calls.push).toEqual([1]);
  });

  it('does not start over after an erase, which forgets the restore', async () => {
    const r = fakeRemote([remoteRow('old', 1)]);
    const s = fakeStore({}, { userId: 'A', pulledAt: stamp(9), pulledId: 'x', pushedAt: stamp(9), restoredAt: stamp(5) });
    await runSync(r.remote, s.store, 'A', now);
    expect(s.data.questions).toEqual([]);
  });

  // A new device downloads the whole account. Sending it all back would double what she pays for.
  it('sends back nothing it just pulled, unless she changed it meanwhile', async () => {
    const r = fakeRemote([remoteRow('same', 1), remoteRow('edited', 2)]);
    const s = fakeStore({ questions: [q('mine', stamp(3))] });
    const apply = s.store.apply;
    s.store.apply = async (rows) => {
      const taken = await apply(rows);
      s.data.questions = s.data.questions.map((x) => (x.id === 'edited' ? q('edited', stamp(4)) : x));
      return taken;
    };
    await runSync(r.remote, s.store, 'A', now);
    expect(r.calls.push).toEqual([2]);
    expect(r.rows.get('questions/same')!.updated_at).toBe(stamp(1));
    expect(r.rows.get('questions/edited')!.data).toMatchObject({ updatedAt: stamp(4) });
  });

  describe('settings', () => {
    const base: Settings = { ...DEFAULT_SETTINGS, name: 'Ana', subjects: { ...DEFAULT_SETTINGS.subjects, GenEd: [{ id: 'math', name: 'Math' }] }, updatedAt: stamp(1) };
    const change = (s: Settings, n: number, patch: Partial<Settings>) => dated(s, { ...s, ...patch, updatedAt: stamp(n) });
    const settingsRow = (s: Settings, n: number): Row => ({ collection: 'settings', id: 'settings', data: s, deleted: false, updated_at: stamp(n) });

    it('sends what two devices changed as one', async () => {
      const r = fakeRemote([settingsRow(change(base, 2, { examDate: '2027-03-21' }), 2)]);
      const s = fakeStore({ settings: change(base, 3, { timer: 'off' }) });
      await runSync(r.remote, s.store, 'A', now);
      expect(r.rows.get('settings/settings')!.data).toMatchObject({ examDate: '2027-03-21', timer: 'off' });
      expect(s.data.settings).toEqual(r.rows.get('settings/settings')!.data);
      await runSync(r.remote, s.store, 'A', now);
      expect(r.calls.push).toEqual([1]);
    });

    // An erased device pulls nothing back, so it does not know what the account has.
    it('does not write over what this device has not seen', async () => {
      const r = fakeRemote([settingsRow(base, 1)]);
      const s = fakeStore({ settings: change(settingsAfterErase(base), 3, { examDate: '2027-03-21' }) }, { userId: 'A', pulledAt: stamp(1), pulledId: 'settings', pushedAt: stamp(2) });
      await runSync(r.remote, s.store, 'A', now);
      expect(r.rows.get('settings/settings')!.data).toMatchObject({ examDate: '2027-03-21', subjects: base.subjects });
    });

    it('asks for them only when it has some to send', async () => {
      const r = fakeRemote();
      const settings = vi.spyOn(r.remote, 'settings');
      const s = fakeStore({ settings: base, questions: [q('q1', stamp(3))] }, { userId: 'A', pushedAt: stamp(2) });
      await runSync(r.remote, s.store, 'A', now);
      expect(settings).not.toHaveBeenCalled();
      expect([...r.rows.keys()]).toEqual(['questions/q1']);
    });
  });

  // A newer version of the app may write what this one cannot read. Its rows are behind the cursor when this one is updated.
  it('starts the download over once after an update, if rows were left out before', async () => {
    const r = fakeRemote([{ ...remoteRow('new', 1), data: { id: 'new', updatedAt: stamp(1) } }]);
    const s = fakeStore({ questions: [q('mine', stamp(2))] });
    expect(await runSync(r.remote, s.store, 'A', now)).toBe(true);
    expect(s.data.questions.map((x) => x.id)).toEqual(['mine']);
    expect(s.state()).toMatchObject({ pulledId: 'new', skippedBy: __APP_VERSION__ });

    r.rows.set('questions/new', remoteRow('new', 1)); // what it reads after the update
    await runSync(r.remote, s.store, 'A', now);
    expect(s.data.questions.map((x) => x.id)).toEqual(['mine']);
    await s.store.setState({ skippedBy: 'the version before' });
    await runSync(r.remote, s.store, 'A', now);
    expect(s.data.questions.map((x) => x.id)).toEqual(['mine', 'new']);
    expect(s.state().skippedBy).toBeUndefined();
  });

  it('refuses to run for a different account', async () => {
    const r = fakeRemote();
    const s = fakeStore({ questions: [q('theirs', stamp(2))] }, { userId: 'A' });
    expect(await runSync(r.remote, s.store, 'B', now)).toBe(false);
    expect(r.calls).toEqual({ pull: 0, push: [] });
    expect(s.state().lastError).toBeTruthy();
    expect(s.state().userId).toBe('A');
  });

  it('adopts the account when the device has none', async () => {
    const s = fakeStore();
    await runSync(fakeRemote().remote, s.store, 'B', now);
    expect(s.state().userId).toBe('B');
  });

  it('running twice changes nothing the second time', async () => {
    const r = fakeRemote([remoteRow('remote', 1)]);
    const s = fakeStore({ questions: [q('local', stamp(2))] });
    await runSync(r.remote, s.store, 'A', now);
    const pushes = r.calls.push.length;
    const size = s.data.questions.length;
    await runSync(r.remote, s.store, 'A', () => stamp(600_000));
    expect(s.data.questions).toHaveLength(size);
    expect(r.calls.push.length).toBe(pushes);
  });
});
