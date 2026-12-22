import type { InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
};

/** The digits of what is typed, as a number no higher than `max`. Empty stays empty. */
export function wholeNumber(text: string, max: number): string {
  // Stripped here rather than with maxLength, so a stray letter never blocks the next digit.
  const digits = text.replace(/\D/g, '').slice(0, String(max).length);
  return Number(digits) > max ? String(max) : digits;
}

/** A field for a whole number. Text, not type="number": a number field also takes "e", "-" and decimals. The arrow keys still step. */
export function NumberField({ value, onChange, min, max, ...rest }: Props) {
  return (
    <input
      className="kn-input"
      {...rest}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={value}
      onChange={(e) => onChange(wholeNumber(e.target.value, max))}
      onKeyDown={(e) => {
        const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
        if (!by) return;
        e.preventDefault();
        onChange(String(Math.min(max, Math.max(min, Number(value) + by))));
      }}
    />
  );
}
