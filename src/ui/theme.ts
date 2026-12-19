import { useSyncExternalStore } from 'react';

/**
 * Light or dark, per device: until she picks one with the toggle (System) the page follows the phone or computer;
 * a pick is kept. public/boot.js sets the theme before the first paint (the same rules as below), so the page never
 * flashes the other one.
 */
export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'let-theme';
const BAR = { light: '#fffdfa', dark: '#281e2b' };
const canMatch = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
const systemDark = () => canMatch && window.matchMedia('(prefers-color-scheme: dark)').matches;

export const parseTheme = (v: string | null): ThemePref => (v === 'light' || v === 'dark' ? v : 'system');
export const resolveTheme = (p: ThemePref, dark: boolean) => (p === 'system' ? (dark ? 'dark' : 'light') : p);

const listeners = new Set<() => void>();

function read(): ThemePref {
  try {
    return parseTheme(localStorage.getItem(KEY));
  } catch {
    return 'system';
  }
}

/**
 * Puts the theme on the page and the browser bar, as a view transition: a cross-fade, opacity only, so nothing
 * moves. Where view transitions are missing it changes at once.
 */
function apply(p: ThemePref) {
  const theme = resolveTheme(p, systemDark());
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  const set = () => {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme]);
    listeners.forEach((l) => l());
  };
  if (!document.startViewTransition) return set();
  root.classList.add('theme-fade');
  const t = document.startViewTransition(set);
  // A second tap mid-switch skips this one; either way the class goes once it settles.
  t.finished.finally(() => root.classList.remove('theme-fade')).catch(() => {});
}

let pref = read();

export function setTheme(p: ThemePref) {
  pref = p;
  try {
    if (p === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
  apply(p);
}

// Under System, follow the device when it switches (sunset, a quick-settings toggle) while the app is open.
if (canMatch) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => pref === 'system' && apply(pref));

/** The theme on the page now, light or dark, kept in step as it changes. */
export function useTheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
  );
}
