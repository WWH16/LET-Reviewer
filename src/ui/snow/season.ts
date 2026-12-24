import { useSyncExternalStore } from 'react';
import { dayKey } from '../../domain/dates';

/** It snows from December 1 to January 6, the Three Kings, every year. `day` is 'YYYY-MM-DD'. */
export const inSeason = (day: string) => day.slice(5) >= '12-01' || day.slice(5) <= '01-06';
/** The month of Home's Christmas greeting. */
export const isDecember = (day: string) => day.slice(5, 7) === '12';

const KEY = 'let-snow';
const listeners = new Set<() => void>();

function read() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

let shown = read();

/** Hides the snow or shows it again, per device, like the theme. */
export function showSnow(on: boolean) {
  shown = on;
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
  listeners.forEach((l) => l());
}

/** Whether it snows in the app now: in season, and not hidden on this device. */
export function useSnow(): boolean {
  const on = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shown,
  );
  return on && inSeason(dayKey(new Date()));
}
