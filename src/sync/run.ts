// One sync: pull what is new, then push what changed. Written against two small interfaces, so it is
// tested with no network and no IndexedDB. Every write is an upsert by id, so a run that stops halfway
// is finished by the next one.

import { fits, nameOf, toPush, versionOf, type Applied, type PushRow, type Records, type Row } from './merge';
import { EPOCH, PULL_ALL, reasonOf, type SyncState } from './trigger';

export interface Remote {
  /** Rows after (updated_at, id), ordered by updated_at then id, at most `limit`. */
  pull(after: { at: string; id: string }, limit: number): Promise<Row[]>;
  push(rows: PushRow[]): Promise<void>;
  /** The settings in the account as they are now. */
  settings(): Promise<Row | null>;
}

export interface Store {
  getState(): Promise<SyncState>;
  setState(patch: Partial<SyncState>): Promise<void>;
  /** When a backup was last restored on this device, if one was. */
  restoredAt(): Promise<string | undefined>;
  /** Merges pulled rows into the device, and tells what it took. */
  apply(rows: readonly Row[]): Promise<Applied>;
  /** The records changed after `since`. */
  changed(since: string): Promise<Records>;
  /** Empties the four synced tables. Device-only values stay. */
  clear(): Promise<void>;
}

export const PAGE = 1000;
export const BATCH = 500;

/** The server refused what a record holds, so sending the same rows again can never help. */
export class Refused extends Error {}
/**
 * The error for a failed push. By Postgres code: 22 is a value it cannot store, 54 one too large or too deep, 23514 one
 * of our own limits on a row (supabase/migrations/20261210000000_limits.sql). HTTP 413: the batch is too large as a whole.
 */
export const refusal = (message: string, code = '', status = 0) => new (/^(22|54)|^23514$/.test(code) || status === 413 ? Refused : Error)(message);

/**
 * Sends these rows and returns those the server refuses. One refused row fails its whole batch, so halves of it, and
 * halves of those, find the row, and the rest goes up. Any other failure throws.
 */
async function send(remote: Remote, rows: PushRow[]): Promise<PushRow[]> {
  try {
    await remote.push(rows);
    return [];
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    if (rows.length === 1) return console.warn(`Not saved to the account: ${nameOf(rows[0])}. ${e.message}`), rows;
    const half = Math.ceil(rows.length / 2);
    return [...(await send(remote, rows.slice(0, half))), ...(await send(remote, rows.slice(half)))];
  }
}

/** Pull then push for `userId`. Never throws: a failure is recorded in `lastError`. True on success. */
export async function runSync(remote: Remote, store: Store, userId: string, now: () => string = () => new Date().toISOString()): Promise<boolean> {
  try {
    let state = await store.getState();
    // Data that last synced as someone else is never uploaded to this account. Sign-in asks first.
    if (state.userId && state.userId !== userId) throw new Error('This device holds another account’s data.');
    if (!state.userId) await store.setState({ userId });

    // Restored records are old by date but may be new to the account, and what came after the backup is only there.
    const restoredAt = await store.restoredAt();
    if (restoredAt && restoredAt !== state.restoredAt) await store.setState({ ...PULL_ALL, pushedAt: EPOCH, restoredAt, refused: [] });
    // Another version of the app left rows it could not read. This one may, and they are behind the cursor.
    if (state.skippedBy && state.skippedBy !== __APP_VERSION__) await store.setState({ ...PULL_ALL, skippedBy: undefined });
    state = await store.getState();

    // What this run pulled is in the account already, so it is not sent back.
    // ponytail: known for this run only, so a first download cut off halfway sends what it had once.
    const pulled = new Set<string>();
    const take = async (rows: readonly Row[]) => {
      const { skipped } = await store.apply(rows);
      for (const r of rows) pulled.add(versionOf(r));
      if (!skipped.length) return;
      console.warn(`Not read from the account: ${skipped.join(', ')}`);
      await store.setState({ skippedBy: __APP_VERSION__ });
    };
    let after = { at: state.pulledAt, id: state.pulledId };
    for (;;) {
      const rows = await remote.pull(after, PAGE);
      if (!rows.length) break;
      await take(rows);
      const last = rows[rows.length - 1];
      after = { at: last.updated_at, id: last.id };
      await store.setState({ pulledAt: after.at, pulledId: after.id });
      if (rows.length < PAGE) break;
    }

    // ponytail: each pushed row comes back once on the next pull (the server restamps it) and is dropped as a tie.
    const due = async () => toPush(await store.changed(state.pushedAt), state.pushedAt).filter((r) => !pulled.has(versionOf(r)));
    let pushStart = now();
    let rows = await due();
    // Her settings go up as one row, over the one there. A device that was erased has not seen that one, and another device
    // may have changed it a moment ago, so it is merged first.
    if (rows.some((r) => r.collection === 'settings')) {
      const theirs = await remote.settings();
      if (theirs) await take([theirs]);
      pushStart = now();
      rows = await due();
    }
    const refused = rows.filter((r) => !fits(r));
    const sent = rows.filter(fits);
    for (let i = 0; i < sent.length; i += BATCH) refused.push(...(await send(remote, sent.slice(i, i + BATCH))));
    const tried = new Set(rows.map(nameOf));
    await store.setState({
      pushedAt: pushStart,
      lastSyncAt: now(),
      lastError: null,
      refused: [...(state.refused ?? []).filter((name) => !tried.has(name)), ...refused.filter((r) => !r.deleted).map(nameOf)],
    });
    return true;
  } catch (e) {
    await store.setState({ lastError: reasonOf(e) });
    return false;
  }
}
