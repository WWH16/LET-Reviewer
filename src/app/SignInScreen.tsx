import { AccountSection } from '../features/settings/AccountSection';
import { Brand } from '../ui/Brand';
import { ThemeToggle } from '../ui/ThemeToggle';
import { Snow, SnowToggle } from '../ui/snow/Snow';
import { btn } from '../ui/btn';

/** The first screen of a build with an account service, until you sign in: the form, and nothing to read first. */
export function SignInScreen() {
  return (
    <main id="main" className="auth">
      {/* As close together as in the app, where they fall in a third of the height. */}
      <Snow flakes={90} />
      {/* The same buttons as in the header, so the theme can be set, and the snow hidden, before signing in. */}
      <div className="auth-theme row">
        <SnowToggle />
        <ThemeToggle className={`${btn.quiet} kn-btn--sm`} />
      </div>
      <p className="kn-brand">
        <Brand />
      </p>
      <AccountSection required />
    </main>
  );
}
