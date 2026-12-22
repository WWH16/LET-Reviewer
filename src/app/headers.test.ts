// What the live site lets a page load (vercel.json). The dev server does not send these headers.
import { expect, it } from 'vitest';
import vercel from '../../vercel.json';

it('lets the photo of a scanned answer sheet show', () => {
  const policy = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy')!.value;
  expect(policy).toMatch(/img-src [^;]*blob:/);
});
