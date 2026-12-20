import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { Skeleton } from './Skeleton';

/**
 * One screen. Sets the tab title and moves focus to the heading when the screen opens,
 * so keyboard and screen-reader users land at the top of the new content.
 * A screen still loading passes `null` children and gets a skeleton.
 * `titleHidden` keeps the h1 for screen readers but hides it where the screen's first
 * block already says where you are (the quiz's status row).
 * `heading` is what the h1 shows when it is not the tab's title, such as Home's greeting.
 * `crumbs` are the screens above this one, top first, shown as a breadcrumb trail over the title.
 */
export function Page({
  title,
  wide,
  titleHidden,
  heading: shown,
  actions,
  crumbs,
  noTrail,
  children,
}: {
  title: string;
  /** The full content width, for tables and grids; without it, one reading column. */
  wide?: boolean;
  titleHidden?: boolean;
  heading?: ReactNode;
  /** Buttons on the title's line. */
  actions?: ReactNode;
  crumbs?: { to: string; label: string }[];
  /** Only the phone's back link: on a wide screen the page itself shows where it sits. */
  noTrail?: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} · LET Prep`;
    heading.current?.focus();
  }, [title]);
  return (
    <main id="main">
      <div className={`kn-frame screen stack-lg${wide ? '' : ' screen--narrow'}`}>
        {crumbs && (
          <>
            {/* Phones and tablets: one back link to the nearest parent. Wide screens keep the full trail. */}
            <Link className="kn-btn kn-btn--link back-link only-narrow" to={crumbs[crumbs.length - 1].to} aria-label={`Back to ${crumbs[crumbs.length - 1].label}`}>
              <Icon name="caret" />
              {crumbs[crumbs.length - 1].label}
            </Link>
            {!noTrail && (
              <nav className="back only-wide" aria-label="Breadcrumb">
                <ol>
                  {crumbs.map((c, i) => (
                    <li key={c.to}>
                      <Link to={c.to}>{c.label}</Link>
                      {i < crumbs.length - 1 && <Icon name="caret" />}
                    </li>
                  ))}
                </ol>
              </nav>
            )}
          </>
        )}
        <div className={titleHidden ? 'sr-only' : 'spread page-head'}>
          <h1 ref={heading} tabIndex={-1}>
            {shown ?? title}
          </h1>
          {actions && <div className="row">{actions}</div>}
        </div>
        {children ?? <Skeleton />}
      </div>
    </main>
  );
}
