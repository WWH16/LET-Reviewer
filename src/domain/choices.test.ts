import { describe, expect, it } from 'vitest';
import { choiceOrder, keepsOrder, originalKey, shown } from './choices';
import type { Key, Question } from './types';

const q = (texts: string[], answer: Key = 'B', explanation = '') =>
  ({ choices: texts.map((text, i) => ({ key: 'ABCD'[i] as Key, text })), answer, explanation }) as Question;

describe('shuffled choices', () => {
  it('reletters the choices and the answer, and maps her letter back to the original key', () => {
    const order: Key[] = ['C', 'A', 'D', 'B'];
    const s = shown(q(['one', 'two', 'three', 'four']), order);
    expect(s.choices.map((c) => `${c.key}:${c.text}`)).toEqual(['A:three', 'B:one', 'C:four', 'D:two']);
    expect(s.answer).toBe('D');
    expect(originalKey(order, 'D')).toBe('B');
  });
  it('keeps the order when a choice points at the others', () => {
    for (const t of ['All of the above', 'None of these', 'Both A and B', 'Only C'])
      expect(keepsOrder(q(['one', 'two', 'three', t]))).toBe(true);
    expect(choiceOrder(q(['one', 'two', 'three', 'All of the above']), () => 0)).toEqual(['A', 'B', 'C', 'D']);
    expect(keepsOrder(q(['Vitamins', 'Above sea level', 'Andes', 'Both hands']))).toBe(false);
  });
  it("reletters the explanation's verdict, so it names the letter she sees", () => {
    const order: Key[] = ['C', 'A', 'D', 'B'];
    const say = (text: string) => shown(q(['one', 'two', 'three', 'four'], 'B', text), order).explanation;
    expect(say('B is correct: vitamin C heals. A rubric scores.')).toBe('D is correct: vitamin C heals. A rubric scores.');
    expect(say('Tama ang B: pang-uri ito.')).toBe('Tama ang D: pang-uri ito.');
    expect(say('B ang tama: pang-uri ito.')).toBe('D ang tama: pang-uri ito.');
    expect(say('The correct answer is B.')).toBe('The correct answer is D.');
    expect(say('A rubric scores performance.')).toBe('A rubric scores performance.');
    expect(say('')).toBe('');
  });
  it('keeps the order when the explanation goes on to name other choices by letter', () => {
    const keeps = (text: string) => keepsOrder(q(['one', 'two', 'three', 'four'], 'B', text));
    for (const t of ['B is correct: 3x = 18. C stops early.', 'B is correct: not easy (A).', 'B is correct, and A subtracts 7.', 'B is correct. A is the discount.'])
      expect(keeps(t)).toBe(true);
    for (const t of ['', 'B is correct: a table allots items. A rubric scores performance.', 'Tama ang B: ang tamad ay kasalungat.', 'A is correct: SUM(A1:A5) adds.'])
      expect(keeps(t)).toBe(false);
  });
  it('shuffles the rest, and shows an unshuffled question as is', () => {
    expect(choiceOrder(q(['one', 'two', 'three', 'four']), () => 0)).not.toEqual(['A', 'B', 'C', 'D']);
    const plain = q(['one', 'two', 'three', 'four']);
    expect(shown(plain, undefined)).toBe(plain);
    expect(originalKey(undefined, 'C')).toBe('C');
  });
});
