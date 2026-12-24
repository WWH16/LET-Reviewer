import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceFetch } from './fetch';

const URL_ = 'https://x.supabase.co';
const RENEW = `${URL_}/auth/v1/token?grant_type=refresh_token`;
const answer = (status: number) => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })));
afterEach(() => vi.unstubAllGlobals());

// supabase-js deletes the session on the device when the service refuses to renew it, whatever the reason.
describe('a refusal to renew the session', () => {
  it.each([402, 409, 429, 540])('counts as no answer when the service is the problem (%i), so the session is kept', async (status) => {
    answer(status);
    await expect(serviceFetch(RENEW, { method: 'POST' })).rejects.toThrow(String(status));
  });
  it.each([400, 401, 403])('goes through when the session is over (%i)', async (status) => {
    answer(status);
    expect((await serviceFetch(RENEW, { method: 'POST' })).status).toBe(status);
  });
});

it('leaves every other answer as it is, so a form can say what is wrong', async () => {
  answer(429);
  expect((await serviceFetch(`${URL_}/auth/v1/token?grant_type=password`)).status).toBe(429);
  expect((await serviceFetch(`${URL_}/rest/v1/docs`)).status).toBe(429);
});
