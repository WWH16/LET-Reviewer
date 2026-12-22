import { expect, it } from 'vitest';
import { count } from './words';

it('a count and its word agree', () => {
  expect(count(1, 'item')).toBe('1 item');
  expect(count(0, 'item')).toBe('0 items');
  expect(count(25, 'item')).toBe('25 items');
  expect(count(1, 'more question')).toBe('1 more question');
  expect(count(1, 'quiz')).toBe('1 quiz');
  expect(count(2, 'quiz')).toBe('2 quizzes');
});
