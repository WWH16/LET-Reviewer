// LET facts the app encodes (plan §3): they set the parts, sizes, timers and the 75% mark. No screen states them as
// the LET's rules, since those can change and the app is only a tool to review with.
//
// The subjects inside each part are hers to name (Settings, Subjects; `subjects.ts`).

import type { Area, Level, TimerSetting } from './types';

export interface PartConfig {
  area: Area;
  name: string;
  items: number;
  minutes: number;
}

export const PARTS: Record<Area, PartConfig> = {
  GenEd: { area: 'GenEd', name: 'General Education', items: 150, minutes: 120 },
  ProfEd: { area: 'ProfEd', name: 'Professional Education', items: 150, minutes: 180 },
  Major: { area: 'Major', name: 'Specialization', items: 150, minutes: 210 }, // 120 items for Math, 100 for TVTEd (plan §3)
};

export const PASSING_AVERAGE = 75;

/** The parts of each level. */
export const partsFor = (level: Level): Area[] => (level === 'secondary' ? ['GenEd', 'ProfEd', 'Major'] : ['GenEd', 'ProfEd']);

/** Real LET time per item, in ms (2 h / 150 items = 48 s for GenEd). */
export const paceMs = (area: Area) => (PARTS[area].minutes * 60000) / PARTS[area].items;

/** Minutes allowed for an n-item exam, scaled from the real LET time and the timer setting. */
export function timeLimit(area: Area, timer: TimerSetting, n: number): number | null {
  if (timer === 'off') return null;
  const base = (PARTS[area].minutes * n) / PARTS[area].items;
  return Math.round(base * (timer === 'real' ? 1 : Number(timer)));
}

/** Minutes to take n items of an exam again that had `of`: the same time per item, and no timer where it had none. */
export const retakeLimit = (limitMin: number | null, n: number, of: number): number | null =>
  limitMin === null ? null : Math.max(1, Math.round((limitMin * n) / of));
