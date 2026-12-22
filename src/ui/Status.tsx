import { focusHeading } from './focus';
import { Icon } from './Icon';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type Announce = (message: string, undo?: () => void) => void;
type Note = { text: string; undo?: () => void; failed?: boolean };
const Ctx = createContext<Announce>(() => {});

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * One persistent status region for short confirmations ("Imported 48 items").
 * It stays in the DOM so screen readers always hear it (a11y R8).
 * Messages stay at least 6 seconds; one with Undo stays 10 seconds, and Ctrl+Z (Cmd+Z) runs it too. Neither closes
 * while the pointer or the focus is on it.
 * A mistake she can fix is never sent here: it is shown inline. A save that failed is, since almost every screen saves:
 * `failureText` gets each failure nothing else answered for, and returns what to say about it, if anything.
 */
export function StatusProvider({ failureText, children }: { failureText: (reason: unknown) => string | null; children: ReactNode }) {
  const [note, setNote] = useState<Note | null>(null);
  const writing = useRef<number | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  /** What had the focus before it came to the message. It gets the focus back when the message goes. */
  const cameFrom = useRef<HTMLElement | null>(null);

  const clear = useCallback(() => {
    window.clearTimeout(writing.current);
    window.clearTimeout(timer.current);
    if (box.current?.contains(document.activeElement)) {
      if (cameFrom.current?.isConnected) cameFrom.current.focus();
      else focusHeading();
    }
    setNote(null);
  }, []);

  const announce = useCallback<Announce>((text, undo) => {
    clear();
    // A fresh write makes screen readers repeat an identical message. A short timeout, not
    // requestAnimationFrame, so a throttled or background tab still shows it at once.
    writing.current = window.setTimeout(() => setNote({ text, undo }), 50);
    // Still in use when its time is up: it stays, and is looked at again every 2 seconds.
    const close = () => {
      if (box.current?.matches(':hover, :focus-within')) timer.current = window.setTimeout(close, 2000);
      else clear();
    };
    timer.current = window.setTimeout(close, undo ? 10000 : 6000);
  }, [clear]);

  // It takes the place of what was just announced, since that did not happen, and stays until dismissed. An open dialog
  // would cover it and keep it out of reach, so that closes first.
  useEffect(() => {
    const onFail = (e: PromiseRejectionEvent) => {
      const text = failureText(e.reason);
      if (!text) return;
      document.querySelector<HTMLDialogElement>('dialog[open]')?.close();
      clear();
      setNote({ text, failed: true });
    };
    window.addEventListener('unhandledrejection', onFail);
    return () => window.removeEventListener('unhandledrejection', onFail);
  }, [clear, failureText]);

  const undo = note?.undo;
  const runUndo = useCallback(() => {
    undo?.();
    clear();
  }, [undo, clear]);

  useEffect(() => {
    if (!undo) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.matches('input, textarea, [contenteditable]');
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || typing) return;
      e.preventDefault();
      runUndo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, runUndo]);

  return (
    <Ctx.Provider value={announce}>
      {children}
      {/* Empty, it is only hidden from sight: screen readers must already know the region when a message lands. */}
      <div
        ref={box}
        onFocus={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) cameFrom.current = e.relatedTarget as HTMLElement | null;
        }}
        className={note ? `kn-toast toast${note.failed ? ' is-failed' : ''}` : 'sr-only'}
      >
        {note && <Icon name={note.failed ? 'alert' : 'check'} />}
        <div className="kn-toast__body">
          <p className="kn-toast__title" role="status" aria-live="polite">
            {!note?.failed && note?.text}
          </p>
          {note?.failed && (
            <p className="kn-toast__title" role="alert">
              {note.text}
            </p>
          )}
          {undo && (
            <button type="button" className="kn-toast__action" aria-keyshortcuts={mac ? 'Meta+Z' : 'Control+Z'} onClick={runUndo}>
              Undo
            </button>
          )}
        </div>
        {note && (
          <button type="button" className="kn-toast__close" aria-label="Dismiss" onClick={clear}>
            <Icon name="cross" />
          </button>
        )}
      </div>
    </Ctx.Provider>
  );
}

export const useAnnounce = () => useContext(Ctx);
