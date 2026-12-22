import { expect, it } from 'vitest';
import { wholeNumber } from './NumberField';

it('keeps the digits of what is typed, up to the most allowed', () => {
  expect(wholeNumber('45', 999)).toBe('45');
  expect(wholeNumber('-5', 999)).toBe('5');
  expect(wholeNumber('1e3', 999)).toBe('13');
  expect(wholeNumber('99999', 999)).toBe('999');
  expect(wholeNumber('200', 150)).toBe('150');
  expect(wholeNumber('0', 999)).toBe('0');
  expect(wholeNumber('', 999)).toBe('');
});
