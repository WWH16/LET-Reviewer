import { useState, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur'> & {
  value: string;
  onSave: (value: string) => void;
};

/**
 * A text field with no Save button: each change is saved as it is typed. Until she leaves it, it shows what she typed
 * and not what was saved, which comes back a moment later and would put the cursor at the end.
 */
export function SavedTextField({ value, onSave, ...rest }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      className="kn-input"
      type="text"
      {...rest}
      value={typed ?? value}
      onChange={(e) => {
        setTyped(e.target.value);
        onSave(e.target.value);
      }}
      onBlur={() => setTyped(null)}
    />
  );
}
