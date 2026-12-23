import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { btn } from '../ui/btn';
import { focusHeading } from '../ui/focus';
import { answering } from './nav';

/** How often an app left open (a phone keeps it in the background for days) asks whether a new version is out. */
const CHECK_MS = 60 * 60 * 1000;
/** Later hides the notice this long. Kept in storage, so a reload or a reopen within it stays quiet too. */
const SNOOZE_MS = 30 * 60 * 1000;
const SNOOZE_KEY = 'let-update-later';

const readSnooze = () => {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY)) || 0;
  } catch {
    return 0;
  }
};

/**
 * Offline support, and how a new version reaches her. Each deploy installs the new version in the
 * background, its files saved for offline use before it can take over; it then waits, so nothing is ever
 * swapped mid-session. This notice says it is ready, and Update reloads into it. Later hides it for 30
 * minutes, then it comes back. Her data lives in the browser's database and her sign-in in its storage, so
 * an update touches neither. Never shown in a quiz or a running mock exam, where it would cover the answers: it waits
 * until she leaves.
 */
export function UpdateNotice() {
  const [snoozedUntil, setSnoozedUntil] = useState(readSnooze);
  const [now, setNow] = useState(() => Date.now());
  const { pathname } = useLocation();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // The browser checks on each launch; these also catch a deploy while the app stays open.
      const check = () => {
        if (!reg.installing && navigator.onLine) reg.update().catch(() => {}); // offline: try next time
      };
      setInterval(check, CHECK_MS);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    },
  });

  // While snoozed, wake when the 30 minutes are up. A phone pauses timers in the background, so coming back
  // to the app also looks at the clock.
  useEffect(() => {
    if (now >= snoozedUntil) return;
    const t = setTimeout(() => setNow(Date.now()), snoozedUntil - now);
    const back = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', back);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', back);
    };
  }, [now, snoozedUntil]);

  const later = () => {
    focusHeading(); // the button goes away with the notice
    const until = Date.now() + SNOOZE_MS;
    try {
      localStorage.setItem(SNOOZE_KEY, String(until));
    } catch {
      /* storage blocked: the snooze lasts until a reload instead */
    }
    setSnoozedUntil(until);
    setNow(Date.now());
  };

  if (!needRefresh || answering(pathname) || now < snoozedUntil) return null;
  return (
    <div className="kn-toast update-notice" role="status">
      <div className="kn-toast__body stack-sm">
        <p className="kn-toast__title">A new version of LET Prep is ready.</p>
        <div className="row">
          <button type="button" className={`${btn.coral} kn-btn--sm`} onClick={() => updateServiceWorker(true)}>
            Update
          </button>
          <button type="button" className={`${btn.inverse} kn-btn--sm`} onClick={later}>
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
