import { useEffect, useRef, useState } from 'react';
import { FieldError, describedBy } from './FieldError';

/**
 * The browser's own date field. Value is 'YYYY-MM-DD' or null (cleared). `min` ('YYYY-MM-DD') turns earlier days
 * away. What she types is kept here until it is a whole day: a half-typed year ("0002") is never saved. If it does
 * not end as one, the date from before comes back and the field says why, once she leaves it or a form asks with
 * `checkValidity()`.
 */
export function DateField({
  id,
  value,
  onChange,
  min,
}: {
  id: string;
  value: string | null;
  onChange: (value: string | null) => void;
  min?: string;
}) {
  const [draft, setDraft] = useState(value ?? '');
  const [error, setError] = useState('');
  /** The saved date from when she came to the field. */
  const before = useRef(value);
  // Not while she is in the field, where the save of one keystroke would land on top of the next, nor over an error.
  useEffect(() => {
    if (document.activeElement?.id !== id && !error) setDraft(value ?? '');
  }, [id, value, error]);
  const save = (field: HTMLInputElement) => {
    if (field.validity.valid) onChange(field.value || null);
  };
  return (
    <>
      <input
        id={id}
        type="date"
        className="kn-input"
        min={min}
        // Keeps the year to four digits.
        max="9999-12-31"
        value={draft}
        aria-invalid={!!error}
        aria-describedby={describedBy(id, error)}
        onFocus={() => (before.current = value)}
        onChange={(e) => {
          // Empty while a part is missing, and kept so: React would put the old date back over what she is typing.
          setDraft(e.target.value);
          setError('');
          save(e.target);
        }}
        // Clearing the parts one by one tells the page about the first one only.
        onKeyUp={(e) => {
          if (value && !e.currentTarget.value) save(e.currentTarget);
        }}
        // Only for what she typed just now, not for a saved date that has passed since.
        onBlur={(e) => {
          if (e.target.validity.badInput || draft !== (value ?? '')) e.target.checkValidity();
        }}
        onInvalid={(e) => {
          setError(e.currentTarget.validity.badInput ? 'This is not a full date. Check the day, month and year.' : 'Pick today or a later date.');
          // A new day and month were saved with the old year on the way here.
          onChange(before.current);
        }}
      />
      <FieldError input={id} text={error} alert />
    </>
  );
}
