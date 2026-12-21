import { useEffect, useState } from 'react';
import { btn } from './btn';
import { Icon } from './Icon';

/**
 * Full screen for a running quiz or mock exam: the page alone on the screen, without the browser's bars or the
 * app's header. The button, Esc or leaving the page ends it. Where the browser cannot do it (an iPhone), there is
 * no button; a phone already hides the app's header while a quiz or exam runs.
 */
export function FullScreenButton() {
  const [on, setOn] = useState(() => document.fullscreenElement !== null);

  useEffect(() => {
    const sync = () => setOn(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      // Results and every other page show with the header again.
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);

  if (!document.fullscreenEnabled) return null;
  return (
    <button
      type="button"
      className={`${btn.quiet} icon-btn`}
      aria-pressed={on}
      aria-label="Full screen"
      data-tip={on ? 'Exit full screen' : 'Full screen'}
      // A browser refuses only outside a click or where the page may not; nothing is lost, so it stays quiet.
      onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {})}
    >
      <Icon name={on ? 'exit-full-screen' : 'full-screen'} />
    </button>
  );
}
