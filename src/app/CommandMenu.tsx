import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { PLACES, SETTINGS_PAGES } from './nav';
import { btn } from '../ui/btn';

const COMMANDS = [
  ...PLACES.map((p) => ({ label: p.label, to: p.to })),
  { label: 'New quiz', to: '/quizzes/new' },
  { label: 'Subjects', to: '/quizzes/subjects' },
  { label: 'Flagged questions', to: '/quizzes/flagged' },
  ...SETTINGS_PAGES.map((p) => ({ label: `Settings: ${p.label}`, to: `/settings/${p.id}` })),
];

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const JUMP_KEYS = mac ? 'Meta+K' : 'Control+K';

/**
 * Jump list: Ctrl+K (Cmd+K on a Mac) or the "Go to" button opens it. A native modal dialog
 * holding a combobox: type to filter, arrows to move, Enter to go, Escape to close.
 * Focus returns to whatever opened it.
 */
export function CommandMenu() {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const id = useId();

  const open = () => {
    const d = ref.current;
    if (!d || d.open) return;
    opener.current = document.activeElement as HTMLElement | null;
    setQuery('');
    setActive(0);
    d.showModal();
    // It remembers where it was scrolled to the last time.
    document.getElementById(`${id}-list`)?.scrollTo(0, 0);
  };

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // A quiz or exam with the screen to itself hides the header, and this dialog in it. Opened there, it would lock
        // the page without showing, so the key does nothing until the header is back.
        if (ref.current?.parentElement?.offsetParent) open();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // `open` touches only refs and state setters, so the first render's copy stays correct.
  }, []);

  const items = COMMANDS.filter((c) => c.label.toLowerCase().includes(query.trim().toLowerCase()));
  const current = Math.min(active, Math.max(0, items.length - 1));

  const go = (to: string) => {
    ref.current?.close();
    navigate(to);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      const next = (current + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      setActive(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && items[current]) {
      e.preventDefault();
      go(items[current].to);
    }
  };

  return (
    <>
      <button type="button" className={`${btn.quiet} kn-btn--sm only-wide`} aria-keyshortcuts={JUMP_KEYS} onClick={open}>
        Go to
        <kbd>{mac ? 'Cmd K' : 'Ctrl K'}</kbd>
      </button>
      <dialog
        ref={ref}
        className="kn-dialog command"
        aria-label="Go to"
        onClose={() => opener.current?.focus()}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
      >
        {/* A visible name over the search, as a search field on a wide screen needs. */}
        <label htmlFor={`${id}-q`} className="kn-field">
          Go to a screen
        </label>
        <input
          className="kn-input"
          id={`${id}-q`}
          type="text"
          role="combobox"
          aria-expanded={items.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={items[current] ? `${id}-${current}` : undefined}
          aria-autocomplete="list"
          placeholder="Quizzes"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            document.getElementById(`${id}-list`)?.scrollTo(0, 0);
          }}
          onKeyDown={onKeyDown}
        />
        <ul id={`${id}-list`} role="listbox" aria-label="Screens" className="command-list" hidden={!items.length}>
          {items.map((c, i) => (
            <li
              key={c.to}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === current}
              onMouseMove={() => setActive(i)}
              onClick={() => go(c.to)}
            >
              {c.label}
            </li>
          ))}
        </ul>
        {/* Always there, so a screen reader says it when it fills. */}
        <p className="command-none muted" role="status">
          {!items.length && 'No screen matches.'}
        </p>
      </dialog>
    </>
  );
}
