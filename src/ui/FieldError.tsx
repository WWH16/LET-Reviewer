import { Icon } from './Icon';

/**
 * A field's error, under the field, tied to it with `aria-describedby` (`${input}-error`).
 * `alert` for one that shows after she has left the field, so a screen reader still says it.
 */
export function FieldError({ input, text, alert }: { input: string; text?: string; alert?: boolean }) {
  if (!text) return null;
  return (
    <p id={`${input}-error`} className="kn-error" role={alert ? 'alert' : undefined}>
      <Icon name="alert" />
      {text}
    </p>
  );
}

/** The `aria-describedby` for a field: its error while it has one, then any help line. */
export const describedBy = (input: string, error?: string, help?: string) =>
  [error ? `${input}-error` : '', help ?? ''].filter(Boolean).join(' ') || undefined;
