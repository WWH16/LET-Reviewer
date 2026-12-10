import { Icon } from './Icon';
import { setTheme, useTheme } from './theme';

/**
 * One icon button beside the app's name: a moon while the page is light, a sun while it is dark, as GitHub and MDN
 * do. Its name and its tooltip say the same thing: what a press does next. Until it is first used, the theme
 * follows the device; after that the choice is kept on this device.
 */
export function ThemeToggle() {
  const dark = useTheme() === 'dark';
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={label}
      data-tip={label}
      onClick={(e) => {
        // The new theme grows out of this button: its centre, which a tap and Enter or Space alike start from.
        const b = e.currentTarget.getBoundingClientRect();
        setTheme(dark ? 'light' : 'dark', { x: b.left + b.width / 2, y: b.top + b.height / 2 });
      }}
    >
      {/* Keyed on the theme, so the new icon turns in each time it changes. */}
      <span key={dark ? 'dark' : 'light'} className="theme-toggle-icon">
        <Icon name={dark ? 'sun' : 'moon'} size={20} />
      </span>
    </button>
  );
}
