import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/**
 * A screen or list with nothing in it yet: what belongs here, why it is empty, and the way to fill it.
 * `children` are the actions.
 */
export function Empty({ icon, title, children, text }: { icon: IconName; title: string; text: ReactNode; children?: ReactNode }) {
  return (
    <div className="tile empty">
      <span className="kn-icon-tile">
        <Icon name={icon} />
      </span>
      <div className="stack-sm">
        <h2>{title}</h2>
        <p className="muted">{text}</p>
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}
