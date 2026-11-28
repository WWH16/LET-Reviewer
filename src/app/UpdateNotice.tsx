import { useState } from 'react';
import { useMatch } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { btn } from '../ui/btn';

/** How often an app left open (a phone keeps it in the background for days) asks whether a new version is out. */
const CHECK_MS = 60 * 60 * 1000;

/**
 * Offline support, and how a new version reaches her. Each deploy installs the new version in the
 * background, its files saved for offline use before it can take over; it then waits, so nothing is ever
 * swapped mid-session. This notice says it is ready, and Update reloads into it. Her data lives in the
 * browser's database and her sign-in in its storage, so an update touches neither. Never shown during a
 * running mock exam: it waits until she leaves the exam.
 */
export function UpdateNotice() {
  const [later, setLater] = useState(false);
  const inExam = useMatch('/mock/:id') !== null;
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

  if (!needRefresh || later || inExam) return null;
  return (
    <div className="update-notice" role="status">
      <p>A new version of LET Prep is ready.</p>
      <div className="row">
        <button type="button" className={btn.primary} onClick={() => updateServiceWorker(true)}>
          Update
        </button>
        <button type="button" className={btn.quiet} onClick={() => setLater(true)}>
          Later
        </button>
      </div>
    </div>
  );
}
