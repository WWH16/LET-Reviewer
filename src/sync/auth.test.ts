import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_STATE, EPOCH, SIGN_IN_AGAIN, type SyncState } from './trigger';

// The Supabase client and the local store are replaced, so these run with no network and no IndexedDB.
const h = vi.hoisted(() => ({
  state: {} as SyncState,
  session: null as { user: { id: string; email: string } } | null,
  sessionError: null as unknown,
  sessionThrows: null as Error | null,
  pull: vi.fn(async () => [] as unknown[]),
  push: vi.fn(async () => {}),
  getUser: vi.fn(async () => ({ data: { user: null as unknown }, error: null as unknown })),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
  rpc: vi.fn(async (_name: string) => ({ error: null as unknown })),
  saveSettings: vi.fn(async (_patch: unknown) => {}),
  changed: vi.fn(async (_since: string) => ({ questions: [], mockExams: [], settings: null, attempts: [] })),
  cleared: 0,
  /** What supabase-js tells the app about the session. */
  tell: (_event: string) => {},
}));

vi.mock('./client', () => ({
  remote: { pull: h.pull, push: h.push },
  supabase: {
    auth: {
      getSession: async () => {
        if (h.sessionThrows) throw h.sessionThrows;
        return { data: { session: h.session }, error: h.sessionError };
      },
      getUser: h.getUser,
      signInWithPassword: h.signInWithPassword,
      signUp: h.signUp,
      verifyOtp: h.verifyOtp,
      updateUser: h.updateUser,
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: h.signOut,
      onAuthStateChange: (heard: (event: string) => void) => void (h.tell = heard),
    },
    rpc: h.rpc,
  },
}));
vi.mock('../db/repo', () => ({ saveSettings: h.saveSettings, nowIso: () => new Date().toISOString() }));
vi.mock('./store', () => ({
  dexieStore: {
    getState: async () => h.state,
    setState: async (patch: Partial<SyncState>) => void (h.state = { ...h.state, ...patch }),
    restoredAt: async () => undefined,
    apply: async () => ({ questions: [], mockExams: [], settings: null, attempts: [], skipped: [] }),
    changed: h.changed,
    clear: async () => void h.cleared++,
  },
}));

import { confirmSignUp, deleteAccount, finishReset, messageFor, replaceDeviceData, requestReset, signIn, signUp, syncNow } from './auth';

beforeEach(() => {
  h.state = { ...EMPTY_STATE };
  h.session = null;
  h.sessionError = null;
  h.sessionThrows = null;
  h.cleared = 0;
  h.pull.mockReset().mockResolvedValue([]);
  h.push.mockReset().mockResolvedValue(undefined);
  h.getUser.mockReset().mockResolvedValue({ data: { user: null }, error: null });
  h.signInWithPassword.mockReset();
  h.signUp.mockReset();
  h.verifyOtp.mockReset();
  h.updateUser.mockReset();
  h.signOut.mockClear();
  h.rpc.mockReset().mockResolvedValue({ error: null });
  h.saveSettings.mockReset().mockResolvedValue(undefined);
  h.changed.mockClear();
  vi.unstubAllGlobals();
});

describe('messageFor', () => {
  it.each([
    [{ code: 'invalid_credentials' }, 'Wrong email or password.'],
    [{ code: 'user_already_exists' }, 'This email already has an account. Sign in instead.'],
    [{ code: 'otp_expired' }, 'That code is wrong or has expired. Send a new one.'],
    [{ code: 'over_email_send_rate_limit' }, 'Too many emails sent. Try again in a few minutes.'],
    [{ code: 'weak_password' }, 'Use 8 characters or more.'],
    [{ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, 'Could not reach the account service. Try again.'],
    [{ message: 'something else' }, 'Could not reach the account service. Try again.'],
  ])('maps %j to its message', (error, text) => {
    expect(messageFor(error)).toBe(text);
  });

  it('says offline only when the device is offline', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(messageFor({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toBe(
      'You are offline. Try again when you are connected.',
    );
  });
});

describe('signUp', () => {
  it('puts an email that already has an account on the email field', async () => {
    h.signUp.mockResolvedValue({ data: { user: { id: 'X', identities: [] } }, error: null });
    expect(await signUp('b@example.test', 'password1')).toEqual({
      ok: false,
      error: 'This email already has an account. Sign in instead.',
      field: 'email',
    });
  });

  it('puts a short password on the password field', async () => {
    h.signUp.mockResolvedValue({ data: { user: null }, error: { code: 'weak_password' } });
    expect(await signUp('b@example.test', 'short')).toEqual({ ok: false, error: 'Use 8 characters or more.', field: 'password' });
  });

  it('keeps a service error for the whole form', async () => {
    h.signUp.mockResolvedValue({ data: { user: null }, error: { code: 'over_email_send_rate_limit' } });
    expect(await signUp('b@example.test', 'password1')).toEqual({
      ok: false,
      error: 'Too many emails sent. Try again in a few minutes.',
    });
  });
});

describe('confirmSignUp', () => {
  beforeEach(() => {
    h.session = { user: { id: 'N', email: 'n@example.test' } };
    h.verifyOtp.mockResolvedValue({ data: { user: { id: 'N' } }, error: null });
  });

  it('opens the welcome for a new account before the app shows', async () => {
    let signedInWhenSaved: boolean | undefined;
    h.saveSettings.mockImplementation(async () => void (signedInWhenSaved = h.state.signedIn));
    expect(await confirmSignUp('n@example.test', '123456')).toEqual({ ok: true });
    expect(h.saveSettings).toHaveBeenCalledWith({ onboarded: false });
    expect(signedInWhenSaved).toBe(false);
    expect(h.state.signedIn).toBe(true);
  });

  it('leaves the device alone when it holds another account', async () => {
    h.state = { ...EMPTY_STATE, userId: 'A' };
    expect(await confirmSignUp('n@example.test', '123456')).toEqual({ ok: false, otherAccount: true });
    expect(h.saveSettings).not.toHaveBeenCalled();
  });

  it('does not open the welcome when signing in to an account she already has', async () => {
    h.signInWithPassword.mockResolvedValue({ data: { user: { id: 'N' } }, error: null });
    await signIn('n@example.test', 'password1');
    expect(h.saveSettings).not.toHaveBeenCalled();
  });

  it('pulls an existing account before it counts as signed in on a new device', async () => {
    let signedInWhenPulled: boolean | undefined;
    h.pull.mockImplementation(async () => ((signedInWhenPulled = h.state.signedIn), []));
    h.signInWithPassword.mockResolvedValue({ data: { user: { id: 'N' } }, error: null });
    await signIn('n@example.test', 'password1');
    expect(signedInWhenPulled).toBe(false);
    expect(h.state.signedIn).toBe(true);
  });
});

describe('signIn', () => {
  const asUser = (id: string) => {
    h.session = { user: { id, email: `${id}@example.test` } };
    h.signInWithPassword.mockResolvedValue({ data: { user: { id } }, error: null });
  };

  it('signs in and syncs when the device has no account yet', async () => {
    asUser('B');
    expect(await signIn('b@example.test', 'password1')).toEqual({ ok: true });
    await syncNow();
    expect(h.state).toMatchObject({ signedIn: true, userId: 'B' });
    expect(h.pull).toHaveBeenCalled();
  });

  // After Erase this device, signing in again is how she gets her account's copy back.
  it('brings the whole account to a device that synced before', async () => {
    h.state = { ...EMPTY_STATE, userId: 'B', lastSyncAt: '2026-11-01T00:00:00.000Z', pulledAt: '2026-11-01T00:00:00.000Z', pulledId: 'x', pushedAt: '2026-11-01T00:00:00.000Z' };
    asUser('B');
    await signIn('b@example.test', 'password1');
    await syncNow();
    expect(h.pull).toHaveBeenCalledWith({ at: EMPTY_STATE.pulledAt, id: '' }, 1000);
    expect(h.state.pushedAt > '2026-11-01').toBe(true);
  });

  it('asks before mixing two accounts', async () => {
    h.state = { ...EMPTY_STATE, userId: 'A' };
    asUser('B');
    expect(await signIn('b@example.test', 'password1')).toEqual({ ok: false, otherAccount: true });
    await syncNow();
    expect(h.state.signedIn).toBe(false);
    expect(h.pull).not.toHaveBeenCalled();
    expect(h.push).not.toHaveBeenCalled();
  });

  it('replaces the device data only when told to', async () => {
    h.state = { ...EMPTY_STATE, userId: 'A', pulledAt: '2026-11-01T00:00:00.000Z' };
    asUser('B');
    await signIn('b@example.test', 'password1');
    await replaceDeviceData();
    expect(h.cleared).toBe(1);
    expect(h.state).toMatchObject({ userId: 'B', signedIn: true });
    expect(h.pull).toHaveBeenCalledWith({ at: EMPTY_STATE.pulledAt, id: '' }, 1000);
  });

  it('reports a wrong password in plain words', async () => {
    h.signInWithPassword.mockResolvedValue({ data: { user: null }, error: { code: 'invalid_credentials' } });
    expect(await signIn('b@example.test', 'nope')).toEqual({ ok: false, error: 'Wrong email or password.', field: 'password' });
  });
});

// A code works once. Supabase takes it before it looks at the new password.
describe('finishReset', () => {
  const user = { id: 'A' };
  beforeEach(async () => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.verifyOtp.mockResolvedValueOnce({ data: { user }, error: null }).mockResolvedValue({ data: { user: null }, error: { code: 'otp_expired', status: 403 } });
    await requestReset('a@example.test');
  });

  it('takes a second password with the same code when the first is refused', async () => {
    h.updateUser.mockResolvedValueOnce({ data: { user: null }, error: { code: 'same_password', status: 422 } }).mockResolvedValue({ data: { user }, error: null });
    expect(await finishReset('a@example.test', '123456', 'the-old-one')).toMatchObject({ ok: false, field: 'password' });
    expect(await finishReset('a@example.test', '123456', 'a-new-one')).toEqual({ ok: true });
    expect(h.state).toMatchObject({ userId: 'A', signedIn: true });
  });

  it('checks every other code, and every code after a new one was sent', async () => {
    h.updateUser.mockResolvedValue({ data: { user: null }, error: { code: 'weak_password', status: 422 } });
    await finishReset('a@example.test', '123456', 'short');
    expect(await finishReset('a@example.test', '654321', 'a-new-one')).toMatchObject({ field: 'code' });
    await requestReset('a@example.test');
    expect(await finishReset('a@example.test', '123456', 'a-new-one')).toMatchObject({ field: 'code' });
  });
});

describe('syncNow', () => {
  it('does nothing signed out', async () => {
    expect(await syncNow()).toBe(false);
    expect(h.pull).not.toHaveBeenCalled();
  });

  // What she changed while a sync ran may have come too late for it.
  it('runs one sync at a time, and one more for every call made meanwhile', async () => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    let open = 0;
    let most = 0;
    h.pull.mockImplementation(async () => {
      most = Math.max(most, ++open);
      await Promise.resolve();
      open--;
      return [];
    });
    expect(await Promise.all([syncNow(), syncNow(), syncNow()])).toEqual([true, true, true]);
    expect(h.pull).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });

  // A clock that was ahead at the last sync and is right again: what she does now is dated before that sync.
  it('sends everything once more when the clock went back since the last sync', async () => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true, pushedAt: '2999-01-01T00:00:00.000Z' };
    expect(await syncNow()).toBe(true);
    expect(h.changed).toHaveBeenCalledWith(EPOCH);
    expect(h.state.pushedAt < '2999').toBe(true);
  });

  // By the time she is online again, the clock may have passed that sync, and nothing would tell.
  it('notices the clock also when it cannot sync', async () => {
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true, pushedAt: '2999-01-01T00:00:00.000Z' };
    h.sessionError = { name: 'AuthRetryableFetchError', message: 'Failed to fetch' };
    expect(await syncNow()).toBe(false);
    expect(h.state.pushedAt).toBe(EPOCH);
  });

  // Her questions and answers are on this device, so only Sign out closes the app.
  it('stays open and asks to sign in again when the server ends the session', async () => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    h.pull.mockRejectedValue(new Error('JWT expired'));
    h.getUser.mockResolvedValue({ data: { user: null }, error: { status: 403, code: 'session_not_found' } });
    expect(await syncNow()).toBe(false);
    expect(h.state).toMatchObject({ signedIn: true, lastError: SIGN_IN_AGAIN });
    expect(h.signOut).toHaveBeenCalled();
  });

  // 402: over quota. 429: too many requests. 540: the project is paused.
  it.each([402, 429, 540])('keeps the session when the service refuses with %i', async (status) => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    h.pull.mockRejectedValue(new Error('Service for this project is restricted'));
    h.getUser.mockResolvedValue({ data: { user: null }, error: { status } });
    expect(await syncNow()).toBe(false);
    expect(h.state).toMatchObject({ signedIn: true, lastError: 'Service for this project is restricted' });
    expect(h.signOut).not.toHaveBeenCalled();
  });

  it('stays signed in when the network is down', async () => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    h.pull.mockRejectedValue(new TypeError('Failed to fetch'));
    h.getUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } });
    expect(await syncNow()).toBe(false);
    expect(h.state.signedIn).toBe(true);
    expect(h.state.lastError).toMatch(/Failed to fetch/);
  });

  // supabase-js hands out a failed renewal for a minute, also to Sync now. Its own try after that succeeds, and nothing would sync then.
  it('syncs when the session is renewed after a sync that failed', async () => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true, lastError: 'Failed to fetch' };
    h.tell('TOKEN_REFRESHED');
    await vi.waitFor(() => expect(h.state).toMatchObject({ lastError: null, lastSyncAt: expect.any(String) }));
  });

  it('does not sync at every renewal, about once an hour', async () => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    h.tell('TOKEN_REFRESHED');
    await new Promise((done) => setTimeout(done, 20));
    expect(h.pull).not.toHaveBeenCalled();
  });

  // Offline with an expired access token, Supabase cannot renew it and returns no session, with a
  // network error. That is not a sign-out: studying offline goes on, and the next sync renews it.
  it('stays signed in when the session cannot be renewed offline', async () => {
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    h.sessionError = { name: 'AuthRetryableFetchError', message: 'Failed to fetch' };
    expect(await syncNow()).toBe(false);
    expect(h.state.signedIn).toBe(true);
    expect(h.pull).not.toHaveBeenCalled();
    // It is a sync that failed all the same, so the header and Account say so.
    expect(h.state.lastError).toMatch(/Failed to fetch/);
  });

  it('stays open and asks to sign in again when the session is gone', async () => {
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    await syncNow();
    expect(h.state).toMatchObject({ signedIn: true, lastError: SIGN_IN_AGAIN });
  });

  it('keeps the reason of any other failure', async () => {
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    h.sessionThrows = new Error('Storage is not available');
    expect(await syncNow()).toBe(false);
    expect(h.state).toMatchObject({ signedIn: true, lastError: 'Storage is not available' });
  });

  // Signing in to the wrong account and closing the app at "This device has another account's data" leaves its session here.
  it('never syncs with the session of another account', async () => {
    h.session = { user: { id: 'B', email: 'b@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
    expect(await syncNow()).toBe(false);
    expect(h.state).toMatchObject({ userId: 'A', signedIn: true, lastError: SIGN_IN_AGAIN });
    expect(h.pull).not.toHaveBeenCalled();
  });

});

// Deleting asks for the password again, so a phone left signed in cannot delete the account.
describe('deleteAccount', () => {
  beforeEach(() => {
    h.session = { user: { id: 'A', email: 'a@example.test' } };
    h.state = { ...EMPTY_STATE, userId: 'A', signedIn: true };
  });

  it('keeps the account when the password is wrong', async () => {
    h.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } });
    const r = await deleteAccount('wrong-pass');
    expect(r).toEqual({ ok: false, error: 'That password is not right.', field: 'password' });
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.state.signedIn).toBe(true);
  });

  it('checks the password against the signed-in email, then deletes', async () => {
    h.signInWithPassword.mockResolvedValue({ data: { user: { id: 'A' } }, error: null });
    const r = await deleteAccount('right-pass');
    expect(h.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.test', password: 'right-pass' });
    expect(h.rpc).toHaveBeenCalledWith('delete_my_account');
    expect(r).toEqual({ ok: true });
    expect(h.state.signedIn).toBe(false);
  });
});
