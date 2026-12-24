// When it snows, and when Home says Merry Christmas.
import { expect, it } from 'vitest';
import { inSeason, isDecember } from './season';

it.each([
  ['2026-11-30', false],
  ['2026-12-01', true],
  ['2026-12-31', true],
  ['2027-01-01', true],
  ['2027-01-06', true],
  ['2027-01-07', false],
  ['2027-07-01', false],
])('snow on %s: %s', (day, snows) => {
  expect(inSeason(day)).toBe(snows);
});

it('greets with Christmas in December only', () => {
  expect(isDecember('2026-12-01')).toBe(true);
  expect(isDecember('2026-12-31')).toBe(true);
  expect(isDecember('2027-01-01')).toBe(false);
});
