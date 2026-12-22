import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

/**
 * Native modal dialog (a11y C8). The background is inert, Escape closes it,
 * and focus returns to whatever opened it. The element marked `data-autofocus`
 * gets focus first, so put that on the safe action.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement as HTMLElement | null;
      d.showModal();
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="kn-dialog"
      aria-labelledby={id}
      onClose={() => {
        // Only when Escape or the cross closed it. A button that closes it has done its own work by now, and the way out
        // must not run on top of that.
        if (open) onClose();
        opener.current?.focus();
      }}
    >
      {open && (
        <div className="stack">
          <h2 id={id} className="kn-dialog__title">
            {title}
          </h2>
          {children}
          {/* Last in the tab order, first in sight: the dialog's own buttons say what closing it means. */}
          <button type="button" className="kn-dialog__close" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="cross" />
          </button>
        </div>
      )}
    </dialog>
  );
}
