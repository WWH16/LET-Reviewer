import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { Dialog } from './Dialog';
import { btn } from './btn';

/**
 * Warns before she leaves a form with changes not yet saved: a dialog for a link or Back inside the app, the
 * browser's own prompt for a reload or a closed tab. The draft is kept either way (draft.ts), so the warning says
 * the work is not saved yet, not that it is lost. Call `release()` just before the form's own navigation (after
 * Save or Cancel), so that one goes through.
 */
export function useLeaveGuard(dirty: boolean, what: string) {
  const released = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && !released.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const dialog = (
    <Dialog open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} title={`Leave ${what}?`}>
      <p>Your changes are not saved yet. They stay on this device as a draft and come back when you return.</p>
      <div className="row">
        <button type="button" className={btn.primary} data-autofocus onClick={() => blocker.reset?.()}>
          Keep editing
        </button>
        <button type="button" className={btn.secondary} onClick={() => blocker.proceed?.()}>
          Leave
        </button>
      </div>
    </Dialog>
  );
  return { dialog, release: () => void (released.current = true) };
}
