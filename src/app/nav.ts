// The app's places, shared by the header, the jump menu and the Settings screens.

import { syncAvailable } from '../sync/trigger';

export interface Place {
  to: string;
  label: string;
  /** True on the screens it leads to, so its link stays lit there. */
  here: (path: string, search: string) => boolean;
  /** Wide screens only: on phones it is reached from Home instead. */
  wideOnly?: boolean;
}

const session = (path: string, search: string, mode: string) => path === '/session' && new URLSearchParams(search).get('mode') === mode;

export const PLACES: Place[] = [
  // A review starts from Home's Work left.
  { to: '/', label: 'Home', here: (p, s) => p === '/' || session(p, s, 'review') },
  {
    to: '/quizzes',
    label: 'Quizzes',
    here: (p, s) => p.startsWith('/quiz') || p.startsWith('/question/') || session(p, s, 'quiz') || session(p, s, 'flagged'),
  },
  { to: '/mock', label: 'Mock exams', here: (p) => p.startsWith('/mock') },
  { to: '/unfinished', label: 'Unfinished', wideOnly: true, here: (p) => p === '/unfinished' },
  { to: '/progress', label: 'Stats', here: (p) => p.startsWith('/progress') },
];

export interface SettingsPage {
  id: string;
  label: string;
  /** What is on the page, for the Settings list. */
  line: string;
}

export const SETTINGS_PAGES: SettingsPage[] = [
  { id: 'profile', label: 'Profile', line: 'Your name and avatar.' },
  { id: 'exam', label: 'Exam', line: 'Level, major, exam date and the mock exam timer.' },
  { id: 'reminder', label: 'Reminder', line: 'A daily study reminder in your calendar.' },
  ...(syncAvailable ? [{ id: 'account', label: 'Account', line: 'Your sign-in, syncing, and deleting your account.' }] : []),
  { id: 'data', label: 'Data', line: 'Back up, restore, sample answers, and erase this device.' },
];
