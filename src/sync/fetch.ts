// How every request to the account service is made.

/** Answers that mean this session itself is over. Any other refusal is the service's own trouble: over quota, paused, too many requests. */
export const sessionOver = (status?: number) => status === 400 || status === 401 || status === 403;

/** Long enough for 500 records from a slow phone. */
const GIVE_UP_MS = 60_000;

/**
 * Gives up after a minute, reading the answer included, or a sync that is never answered would hold back every later one.
 *
 * A service that refuses to renew the session counts as one that cannot be reached. supabase-js deletes the session on
 * the device at any refusal it does not know, and she would have to sign in again once the service is back.
 */
export const serviceFetch: typeof fetch = async (input, init) => {
  const giveUp = new AbortController();
  // The name keeps supabase-js from sending a download again, which it does after any other failure.
  setTimeout(() => giveUp.abort(new DOMException('The account service did not answer within a minute.', 'AbortError')), GIVE_UP_MS);
  const answer = await fetch(input, { ...init, signal: giveUp.signal });
  if (!answer.ok && !sessionOver(answer.status) && String(input).includes('grant_type=refresh_token')) throw new Error(`The account service answered ${answer.status}.`);
  return answer;
};
