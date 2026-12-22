import { describe, expect, it } from 'vitest';
import { answering, inExam } from './nav';

describe('inExam', () => {
  it('is true only while a mock exam runs, not on the screens around it', () => {
    const paths = ['/mock/3f2a', '/mock', '/mock/results', '/mock/3f2a/results', '/mock/3f2a/print', '/mock/3f2a/entry', '/'];
    expect(paths.filter(inExam)).toEqual(['/mock/3f2a']);
  });
});

describe('answering', () => {
  it('is true in a quiz and a running mock exam, not on the screens around them', () => {
    const paths = ['/session', '/mock/3f2a', '/mock/3f2a/results', '/quizzes', '/quiz/quiz-a', '/quizzes/results', '/'];
    expect(paths.filter(answering)).toEqual(['/session', '/mock/3f2a']);
  });
});
