import type { ReactNode } from 'react';

/**
 * One setting as a row, as Windows and macOS settings lay them out: its name and what it does on the left,
 * the control on the right (under the text on phones). `toggle` makes the whole row the checkbox's label,
 * so a tap anywhere on it switches the setting.
 */
export function SettingRow({ label, hint, htmlFor, toggle, children }: { label: string; hint?: ReactNode; htmlFor?: string; toggle?: boolean; children: ReactNode }) {
  const hintEl = hint && <span className="meta">{hint}</span>;
  if (toggle)
    return (
      <label className="setting-row">
        <span className="setting-text">
          <span className="setting-name">{label}</span>
          {hintEl}
        </span>
        <span className="setting-control">{children}</span>
      </label>
    );
  return (
    <div className="setting-row">
      <span className="setting-text">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="setting-name">
            {label}
          </label>
        ) : (
          <span className="setting-name">{label}</span>
        )}
        {hintEl}
      </span>
      <div className="setting-control">{children}</div>
    </div>
  );
}
