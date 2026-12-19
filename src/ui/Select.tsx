import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** Kiln's select: the browser's own list, so it opens the phone's picker, with Kiln's field and chevron. */
export function Select({ id, value, onChange, children }: { id: string; value: string | number; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <span className="kn-select">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <Icon name="chevron-down" />
    </span>
  );
}
