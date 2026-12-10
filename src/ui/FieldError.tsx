import { Icon } from './Icon';

/** A field's error, under the field, tied to it with `aria-describedby` (`${input}-error`). */
export function FieldError({ input, text }: { input: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={`${input}-error`} className="field-error">
      <Icon name="alert" size={16} />
      {text}
    </p>
  );
}

/** The `aria-describedby` for a field: its error while it has one, then any help line. */
export const describedBy = (input: string, error?: string, help?: string) =>
  [error ? `${input}-error` : '', help ?? ''].filter(Boolean).join(' ') || undefined;
