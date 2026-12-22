import Dexie from 'dexie';

/** Whether the storage was full, also when Dexie wrapped the reason: in `inner` for a transaction, in `failures` for many rows. */
const isFull = (reason: unknown): boolean => {
  const e = (reason ?? {}) as { name?: string; inner?: unknown; failures?: unknown[] };
  return e.name === 'QuotaExceededError' || (!!e.inner && isFull(e.inner)) || !!e.failures?.some(isFull);
};

/** What to say when a save failed: what was not saved, then what to do about it. */
export const saveError = (reason: unknown, what = 'your last change') =>
  `Could not save ${what}. ${isFull(reason) ? 'Free some space on this device' : 'Reload the app'}, then try again.`;

/** For a failure nothing else answered for: what to say when it came from the device's own database, null when it did not. */
export const failureText = (reason: unknown) => (reason instanceof Dexie.DexieError ? saveError(reason) : null);
