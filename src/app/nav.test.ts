import { describe, expect, it } from 'vitest';
import { inExam } from './nav';

describe('inExam', () => {
  it('is true only while a mock exam runs, not on the screens around it', () => {
    const paths = ['/mock/3f2a', '/mock', '/mock/results', '/mock/3f2a/results', '/mock/3f2a/print', '/mock/3f2a/entry', '/'];
    expect(paths.filter(inExam)).toEqual(['/mock/3f2a']);
  });
});
