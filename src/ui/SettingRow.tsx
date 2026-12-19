import type { ReactNode } from 'react';

const Words = ({ label, hint, htmlFor }: { label: string; hint?: ReactNode; htmlFor?: string }) => (
  <span className="setting-text">
    {htmlFor ? (
      <label htmlFor={htmlFor} className="setting-name">
        {label}
      </label>
    ) : (
      <span className="setting-name">{label}</span>
    )}
    {hint && <span className="caption">{hint}</span>}
  </span>
);

/** One setting as a row: its name and what it does on the left, the control on the right (under the text on phones). */
export function SettingRow({ label, hint, htmlFor, children }: { label: string; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="setting-row">
      <Words label={label} hint={hint} htmlFor={htmlFor} />
      <div className="setting-control">{children}</div>
    </div>
  );
}

/** A setting that is on or off: the whole row is the switch's label, so a tap anywhere on it flips it. */
export function SettingToggle({ label, hint, checked, onChange }: { label: string; hint?: ReactNode; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="setting-row kn-toggle">
      <Words label={label} hint={hint} />
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
