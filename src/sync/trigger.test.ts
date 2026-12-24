import { expect, it, vi } from 'vitest';
import type { SyncState } from './trigger';

// A failed sync must leave its reason, or nobody can find out why a device stopped syncing.
it('keeps the reason when the account code does not load', async () => {
  let saved: Partial<SyncState> = { signedIn: true };
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'x');
  vi.doMock('./auth', () => ({ syncNow: async () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')) }));
  vi.doMock('../db/db', () => ({ db: { transaction: (_mode: string, _table: unknown, work: () => unknown) => work() } }));
  vi.doMock('../db/repo', () => ({ getMeta: async () => saved, setMeta: async (_key: string, value: SyncState) => void (saved = value) }));
  vi.resetModules();
  try {
    (await import('./trigger')).requestSync();
    await vi.waitFor(() => expect(saved).toEqual({ signedIn: true, lastError: 'Failed to fetch dynamically imported module' }));
  } finally {
    vi.unstubAllEnvs();
  }
});
