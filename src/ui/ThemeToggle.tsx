import { Icon } from './Icon';
import { setTheme, useTheme } from './theme';
import { btn } from './btn';

/**
 * One icon button: a moon while the page is light, a sun while it is dark. Its name and its tooltip say the same
 * thing: what a press does next. Until it is first used, the theme follows the device; after that the choice is
 * kept on this device.
 */
export function ThemeToggle({ className = btn.quiet }: { className?: string }) {
  const dark = useTheme() === 'dark';
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button type="button" className={`${className} icon-btn`} aria-label={label} data-tip={label} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}
