import { useLayoutEffect, useState } from 'react';
import { Icon } from './Icon';

/** Whether a mouse button or a finger is down. A tap sends both mouse events too, right before its click. */
let pressing = false;
const ENDS = ['mouseup', 'keydown'] as const;
if (typeof window !== 'undefined') {
  window.addEventListener('mousedown', () => (pressing = true), true);
  for (const e of ENDS) window.addEventListener(e, () => (pressing = false), true);
}

/**
 * A field's error, under the field, tied to it with `aria-describedby` (`${input}-error`).
 * `alert` for one that shows after she has left the field, so a screen reader still says it.
 * One that comes up as she presses something else waits for the end of that press: it pushes down what is below it,
 * and the press would miss.
 */
export function FieldError({ input, text, alert }: { input: string; text?: string; alert?: boolean }) {
  const [shown, setShown] = useState(text);
  useLayoutEffect(() => {
    if (!text || !pressing) return setShown(text);
    let timer = 0;
    const show = () => void (timer = window.setTimeout(() => setShown(text)));
    for (const e of ENDS) window.addEventListener(e, show, { once: true });
    return () => {
      for (const e of ENDS) window.removeEventListener(e, show);
      window.clearTimeout(timer);
    };
  }, [text]);
  if (!text || !shown) return null;
  return (
    <p id={`${input}-error`} className="kn-error" role={alert ? 'alert' : undefined}>
      <Icon name="alert" />
      {shown}
    </p>
  );
}

/** The `aria-describedby` for a field: its error while it has one, then any help line. */
export const describedBy = (input: string, error?: string, help?: string) =>
  [error ? `${input}-error` : '', help ?? ''].filter(Boolean).join(' ') || undefined;
