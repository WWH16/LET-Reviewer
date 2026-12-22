// The app's places, shared by the header, the jump menu and the Settings screens.

import { syncAvailable } from '../sync/trigger';
import type { IconName } from '../ui/Icon';
import type { Tone } from '../ui/IconTile';

export interface Place {
  to: string;
  label: string;
  /** Over its name in the phone's bar. */
  icon: IconName;
  /** True on the screens it leads to, so its link stays lit there. */
  here: (path: string, search: string) => boolean;
  /** Wide screens only: on phones it is reached from Home instead. */
  wideOnly?: boolean;
}

const session = (path: string, search: string, mode: string) => path === '/session' && new URLSearchParams(search).get('mode') === mode;

export const PLACES: Place[] = [
  // A review starts from Home's Work left.
  { to: '/', label: 'Home', icon: 'home', here: (p, s) => p === '/' || session(p, s, 'review') },
  {
    to: '/quizzes',
    label: 'Quizzes',
    icon: 'practice',
    here: (p, s) => p.startsWith('/quiz') || p.startsWith('/question/') || session(p, s, 'quiz') || session(p, s, 'flagged'),
  },
  { to: '/mock', label: 'Mock exams', icon: 'mock', here: (p) => p.startsWith('/mock') },
  { to: '/unfinished', label: 'Unfinished', icon: 'clock', wideOnly: true, here: (p) => p === '/unfinished' },
  { to: '/progress', label: 'Stats', icon: 'stats', here: (p) => p.startsWith('/progress') },
];

/** True while a mock exam has the screen to itself (/mock/<its id>). The list at /mock/results is not one. */
export const inExam = (path: string) => /^\/mock\/(?!results$)[^/]+$/.test(path);

/** True in a quiz or a running mock exam, where a notice would cover the answers. A quiz's results share its address. */
export const answering = (path: string) => path === '/session' || inExam(path);

export interface SettingsPage {
  id: string;
  label: string;
  /** What is on the page, for the Settings list. */
  line: string;
  /** Its icon tile in the Settings list. */
  icon: IconName;
  tone: Tone;
}

export const SETTINGS_PAGES: SettingsPage[] = [
  { id: 'profile', label: 'Profile', line: 'Your name and avatar.', icon: 'user', tone: 'coral' },
  { id: 'exam', label: 'Exam', line: 'Level, major, exam date, and how quizzes and mock exams run.', icon: 'graduation', tone: 'plum' },
  { id: 'reminder', label: 'Reminder', line: 'A daily study reminder in your calendar.', icon: 'bell', tone: 'olive' },
  ...(syncAvailable ? [{ id: 'account', label: 'Account', line: 'Your sign-in, syncing, and deleting your account.', icon: 'cloud', tone: 'coral' } satisfies SettingsPage] : []),
  { id: 'data', label: 'Data', line: 'Back up, restore, sample answers, and erase this device.', icon: 'database', tone: 'plum' },
];
