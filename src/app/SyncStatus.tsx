import { useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { useMeta } from '../db/hooks';
import { btn } from '../ui/btn';
import { Icon } from '../ui/Icon';
import { EMPTY_STATE, SIGN_IN_AGAIN, syncAvailable, type SyncState } from '../sync/trigger';

const subscribe = (changed: () => void) => {
  window.addEventListener('online', changed);
  window.addEventListener('offline', changed);
  return () => {
    window.removeEventListener('online', changed);
    window.removeEventListener('offline', changed);
  };
};

/**
 * In the header only while this device is not syncing: offline (her changes wait here, safe), or online with the
 * last sync failed. Either leads to Account, which says more and has Sync now. While all is well it shows nothing.
 * The region stays in the page, hidden from sight, so screen readers hear the change when it lands.
 */
export function SyncStatus() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  const sync = useMeta<SyncState>('sync', EMPTY_STATE);
  if (!syncAvailable || !sync?.signedIn) return null;
  const problem = !online || !!sync.lastError;
  // An icon, like the theme toggle beside it, so the header keeps one row; the words are its tooltip and its name.
  const label = !online
    ? 'Offline: changes sync when you are back online'
    : sync.lastError === SIGN_IN_AGAIN
      ? 'Not syncing: open Account to sign in again'
      : 'Sync failed: open Account to try again';
  return (
    <span role="status" className={problem ? '' : 'sr-only'}>
      {problem && (
        <Link className={`${btn.quiet} kn-btn--sm icon-btn sync-status${online ? ' is-failed' : ''}`} to="/settings/account" data-tip={label}>
          <Icon name={online ? 'alert' : 'cloud-off'} />
          <span className="sr-only">{label}</span>
        </Link>
      )}
    </span>
  );
}
