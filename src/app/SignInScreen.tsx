import { AccountSection } from '../features/settings/AccountSection';
import { Brand } from '../ui/Brand';
import { ThemeToggle } from '../ui/ThemeToggle';
import { btn } from '../ui/btn';

/** The first screen of a build with an account service, until you sign in: the form, and nothing to read first. */
export function SignInScreen() {
  return (
    <main id="main" className="auth">
      {/* The same toggle as in the header, so the theme can be set before signing in. */}
      <div className="auth-theme">
        <ThemeToggle className={`${btn.quiet} kn-btn--sm`} />
      </div>
      <p className="kn-brand">
        <Brand />
      </p>
      <AccountSection required />
      <p className="muted">Practice for the LET, online or offline.</p>
    </main>
  );
}
