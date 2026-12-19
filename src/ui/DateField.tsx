import { useEffect, useState } from 'react';

/**
 * The browser's own date field. Value is 'YYYY-MM-DD' or null (cleared). `min` ('YYYY-MM-DD') turns earlier days
 * away. What she types is kept here until it is a whole day: a half-typed year ("0002") is never saved.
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
  useEffect(() => setDraft(value ?? ''), [value]);
  return (
    <input
      id={id}
      type="date"
      className="kn-input"
      min={min}
      value={draft}
      onChange={(e) => {
        const day = e.target.value;
        if (e.target.validity.badInput) return;
        setDraft(day);
        if (!day || !min || day >= min) onChange(day || null);
      }}
    />
  );
}
