// The only file in src/sync the rest of the app imports. It has no Supabase code: the client, the
// merge and the account calls load on demand, so a signed-out user never downloads them.

import { db } from '../db/db';
import { getMeta, setMeta } from '../db/repo';

/** False when the build has no Supabase project: the Account section is hidden and nothing here runs. */
export const syncAvailable = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** This device's sync position. Kept in `meta` (key 'sync'), never synced. */
export interface SyncState {
  /** The account this device's data belongs to. Kept after sign-out, so a different account is noticed. */
  userId: string | null;
  /** From signing in to Sign out. A session that ends by itself leaves it on, with SIGN_IN_AGAIN as the error, so she studies on. */
  signedIn: boolean;
  /** Pull cursor: the `updated_at` and id of the last row applied. */
  pulledAt: string;
  pulledId: string;
  /** Push cursor: device time when the last successful push started. */
  pushedAt: string;
  /** The last backup restore a sync has started over for. */
  restoredAt?: string;
  /** The version of the app that last left rows it could not read in the account. */
  skippedBy?: string;
  lastSyncAt: string | null;
  lastError: string | null;
  /** The records her account does not take, as `collection/id`: too large, or with something in them it cannot store. They are only here. */
  refused?: string[];
}

export const EPOCH = '1970-01-01T00:00:00.000Z';
/** The server's refusal once an account holds 100 MB (supabase/migrations/20261210000000_limits.sql). */
export const ACCOUNT_FULL = 'This account is full.';
/** The session is over: a new password elsewhere, or too long unused. Everything on the device stays open; only syncing waits. */
export const SIGN_IN_AGAIN = 'Sign in again.';
/** The pull cursor from the beginning: everything in the account comes down once more. */
export const PULL_ALL = { pulledAt: EPOCH, pulledId: '' };
export const EMPTY_STATE: SyncState = { userId: null, signedIn: false, ...PULL_ALL, pushedAt: EPOCH, lastSyncAt: null, lastError: null, refused: [] };

export const getState = () => getMeta<SyncState>('sync', EMPTY_STATE);
export const setState = (patch: Partial<SyncState>) =>
  db.transaction('rw', db.meta, async () => void (await setMeta('sync', { ...(await getState()), ...patch })));

/** What a failed sync keeps in `lastError`, for Account to show: nobody sees the console of her phone. supabase-js puts the error's name in front. */
export const reasonOf = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^\w*Error: /, '');

/** Starts a background sync and returns at once. Does nothing signed out or with no project set. Never throws. */
export function requestSync(): void {
  if (!syncAvailable) return;
  import('./auth').then((m) => m.syncNow()).catch((e) => setState({ lastError: reasonOf(e) })).catch(() => {});
}
