import { describe, expect, it } from 'vitest';
import { dated, mergeSettings } from './settings';
import { DEFAULT_SETTINGS, settingsAfterErase, type Settings, type Subject } from './types';

const T = (h: string) => `2026-12-24T${h}:00.000Z`;
const subjects = (...GenEd: Subject[]) => ({ ...DEFAULT_SETTINGS.subjects, GenEd });
const math = { id: 'math', name: 'Math' };
const english = { id: 'english', name: 'English' };

/** What both devices start from. */
const base: Settings = { ...DEFAULT_SETTINGS, name: 'Ana', subjects: subjects(math), updatedAt: T('08:00') };
const change = (s: Settings, h: string, patch: Partial<Settings>) => dated(s, { ...s, ...patch, updatedAt: T(h) });

describe('mergeSettings', () => {
  it('keeps what each device changed, the later of two changes to one setting, and both new subjects', () => {
    const phone = change(change(base, '09:00', { subjects: subjects(math, english) }), '11:00', { timer: 'off' });
    const laptop = change(base, '10:00', { examDate: '2027-03-21', timer: '2', subjects: subjects(math, { id: 'art', name: 'Art' }) });
    for (const merged of [mergeSettings(phone, laptop, T('12:00'))!, mergeSettings(laptop, phone, T('12:00'))!]) {
      expect(merged).toMatchObject({ name: 'Ana', examDate: '2027-03-21', timer: 'off', updatedAt: T('12:00') });
      expect(merged.subjects.GenEd).toEqual([math, english, { id: 'art', name: 'Art' }]);
    }
  });

  it('removes a subject the other device removed, unless it was renamed here since', () => {
    const removed = change(base, '10:00', { subjects: subjects() });
    const renamed = (h: string) => change(base, h, { subjects: subjects({ id: 'math', name: 'Algebra' }) });
    expect(mergeSettings(renamed('09:00'), removed, T('12:00'))!.subjects.GenEd).toEqual([]);
    expect(mergeSettings(removed, renamed('11:00'), T('12:00'))!.subjects.GenEd).toEqual([{ id: 'math', name: 'Algebra' }]);
    expect(mergeSettings(renamed('11:00'), removed, T('12:00'))).toBeNull();
  });

  // A new date for settings that did not change would travel between her devices for ever.
  it('settles: takes the merged version as it is, and leaves it alone after that', () => {
    const phone = change(base, '09:00', { examDate: '2027-03-21' });
    const laptop = change(base, '10:00', { timer: 'off' });
    const merged = mergeSettings(phone, laptop, T('12:00'))!;
    expect(mergeSettings(laptop, merged, T('13:00'))).toBe(merged);
    expect(mergeSettings(merged, structuredClone(merged), T('14:00'))).toBeNull();
    expect(mergeSettings(merged, laptop, T('14:00'))).toBeNull();
    expect(mergeSettings(null, laptop, T('14:00'))).toBe(laptop);
  });

  it('dates the merged version after both, also when the clock is behind', () => {
    const merged = mergeSettings(change(base, '09:00', { timer: 'off' }), change(base, '10:00', { shortcuts: false }), T('07:00'))!;
    expect(merged.updatedAt).toBe('2026-12-24T10:00:00.001Z');
  });

  it('counts settings from before these dates as changed when they were saved', () => {
    const old = { ...base, major: 'Filipino', subjects: subjects(english), updatedAt: T('10:00') };
    const merged = mergeSettings(change({ ...base, major: 'English' }, '11:00', { timer: 'off' }), old, T('12:00'))!;
    expect(merged).toMatchObject({ major: 'Filipino', timer: 'off' });
    expect(merged.subjects.GenEd).toEqual([math, english]); // an old version cannot tell a removed subject from one it never had
    expect(mergeSettings(base, old, T('12:00'))!.subjects.GenEd).toEqual([english, math]);
  });

  it('gives an erased device what the account has, with what she changed since', () => {
    const erased = change(settingsAfterErase({ ...base, name: 'Old name' }), '11:00', { examDate: '2027-03-21' });
    expect(mergeSettings(erased, base, T('12:00'))).toMatchObject({ name: 'Ana', examDate: '2027-03-21', subjects: subjects(math) });
  });
});
