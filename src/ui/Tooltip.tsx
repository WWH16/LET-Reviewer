import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * The app's one tooltip. Any control with `data-tip="Verb-first label"` shows it: on mouse hover after a short
 * pause, and at once on keyboard focus (never on touch, where the control's own label is the only way). A
 * control with `aria-keyshortcuts` shows its keys in it too, in the platform's own words. The tooltip is extra:
 * each control still has its own `aria-label` or visible text. It sits in the top layer (popover), so dialogs
 * and scrolling panels never cover or cut it. It stays while the pointer is on it, to be read zoomed in, and the
 * pointer goes through it: what lies under it can still be clicked, and shows its own tip.
 */
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
const KEY: Record<string, [mac: string, other: string]> = {
  Control: ['⌃', 'Ctrl'],
  Meta: ['⌘', 'Win'],
  Alt: ['⌥', 'Alt'],
  Shift: ['⇧', 'Shift'],
  Enter: ['Return', 'Enter'],
  Escape: ['Esc', 'Esc'],
  ArrowLeft: ['←', '←'],
  ArrowRight: ['→', '→'],
};

/** "Control+K" as the keys she presses: ["Ctrl", "K"], or ["⌘", "K"] where the shortcut names Meta. */
export function shortcutKeys(shortcut: string | null): string[] {
  if (!shortcut) return [];
  return shortcut
    .split(' ')[0]
    .split('+')
    .map((k) => KEY[k]?.[mac ? 0 : 1] ?? (k.length === 1 ? k.toUpperCase() : k));
}

type Tip = { text: string; keys: string[] };

/** The space between a control and its tooltip, and between the tooltip and the screen's edge. */
const GAP = 8;

export function TooltipLayer() {
  const ref = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const timer = useRef(0);
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    const hide = () => {
      clearTimeout(timer.current);
      if (!target.current) return;
      target.current = null;
      setTip(null);
    };
    const show = (el: HTMLElement) => {
      target.current = el;
      setTip({ text: el.dataset.tip ?? '', keys: shortcutKeys(el.getAttribute('aria-keyshortcuts')) });
    };
    // The way over the gap counts as on it.
    const onTip = ({ clientX: x, clientY: y }: PointerEvent) => {
      const r = ref.current?.getBoundingClientRect();
      return !!r && x > r.left - GAP && x < r.right + GAP && y > r.top - GAP && y < r.bottom + GAP;
    };
    /** The control the pointer is on, or whose tooltip it is on. */
    let over: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tip]') ?? (target.current && onTip(e) ? target.current : null);
      if (el === over) return;
      over = el;
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => (el ? show(el) : hide()), 150);
    };
    const focus = (e: FocusEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>('[data-tip]') ?? null;
      if (el && (e.target as Element).matches(':focus-visible')) show(el);
      else hide();
    };
    const blur = (e: FocusEvent) => {
      if (target.current && !target.current.contains(e.relatedTarget as Node | null)) hide();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', hide);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', blur);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('keydown', hide);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', blur);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // Once its words are in: under the control, centred on it, kept 8px inside the screen; above it when there is no room below.
  useLayoutEffect(() => {
    const el = ref.current;
    const t = target.current;
    if (!el) return;
    const on = !!tip && !!t?.isConnected;
    el.classList.toggle('is-on', on);
    if (el.showPopover) {
      if (on && !el.matches(':popover-open')) el.showPopover();
      if (!on && el.matches(':popover-open')) el.hidePopover();
    }
    if (!on || !t) return;
    const r = t.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = el;
    const top = r.bottom + GAP + h > window.innerHeight - GAP ? r.top - GAP - h : r.bottom + GAP;
    // The page's width without the scrollbar, so a tooltip at the right edge never slips under it.
    const left = Math.min(Math.max(GAP, r.left + r.width / 2 - w / 2), document.documentElement.clientWidth - GAP - w);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }, [tip]);

  return (
    <div ref={ref} className="tooltip" role="tooltip" popover="manual">
      {tip?.text}
      {tip && tip.keys.length > 0 && (
        <span className="tooltip-keys">
          {tip.keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
        </span>
      )}
    </div>
  );
}
