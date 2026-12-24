// The app's Christmas snow. It is all decoration: hidden from screen readers, and nothing in it takes a click.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { dayKey } from '../../domain/dates';
import { btn } from '../btn';
import { Icon } from '../Icon';
import { inSeason, showSnow, useSnow } from './season';
import { aside, covered, ice, outline, seeded } from './shape';
import './snow.css';

/** Flakes over the whole window. A phone shows two thirds of them. */
const FLAKES = 90;
/** Seconds the slowest flake takes to fall. */
const SLOWEST = 34;

/** Flakes behind the page. CSS moves them, and a script runs only while the mouse moves: they give way to it, and float back once it rests. */
export function Fall() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const flakes = [...ref.current!.querySelectorAll('i')];
    let last = 0;
    let rest = 0;
    const move = (e: PointerEvent) => {
      // Ten times a second is enough, because CSS makes the way smooth.
      if (e.pointerType !== 'mouse' || e.timeStamp - last < 100) return;
      last = e.timeStamp;
      // Every place first and then every move, or the page would be laid out again for each flake.
      const places = flakes.map((flake) => flake.getBoundingClientRect());
      flakes.forEach((flake, i) => (flake.style.transform = aside(places[i].x - e.clientX, places[i].y - e.clientY)));
      clearTimeout(rest);
      rest = window.setTimeout(() => flakes.forEach((flake) => (flake.style.transform = '')), 500);
    };
    addEventListener('pointermove', move);
    return () => removeEventListener('pointermove', move);
  }, []);
  // With this seed no part of the page is without a near one.
  const rand = seeded(405);
  return (
    <div ref={ref} className="fall" aria-hidden="true">
      {Array.from({ length: FLAKES }, (_, i) => {
        // Even from side to side, by the golden ratio, and the rest by chance, or they would fall in rows. Near flakes are
        // larger, brighter and faster, and the nearest are crystals.
        const near = rand();
        const crystal = near > 0.85;
        // Whole seconds, so the rounds end together: Chrome wakes the page and restyles every flake each time one ends.
        const time = Math.round(SLOWEST * (1 - near * 0.44));
        const sway = 4 + Math.floor(rand() * 3);
        return (
          <i
            key={i}
            style={{
              left: `${((i * 61.803 + 7) % 100).toFixed(2)}%`,
              width: `${(crystal ? near ** 2 * 12 : 2.4 + near ** 2 * 5.6).toFixed(1)}px`,
              opacity: 0.4 + near * 0.4,
              animationDuration: `${time}s, ${sway}s`,
              // Each starts part of the way down, so the page opens in the middle of the snow.
              animationDelay: `-${Math.floor(rand() * time)}s, -${Math.floor(rand() * sway)}s`,
            }}
          >
            {crystal && <Icon name="snow" />}
          </i>
        );
      })}
    </div>
  );
}

/**
 * One icon button, while it is the season: in the header, or at the top of a screen without one. Like the theme's, its
 * name and its tooltip say what a press does next. Snow moves by itself, so every screen that has it has this button too.
 */
export function SnowToggle() {
  const snowing = useSnow();
  if (!inSeason(dayKey(new Date()))) return null;
  const label = snowing ? 'Hide snow' : 'Show snow';
  return (
    <button type="button" className={`${btn.quiet} kn-btn--sm icon-btn snow-toggle`} aria-label={label} data-tip={label} onClick={() => showSnow(!snowing)}>
      <Icon name={snowing ? 'snow' : 'no-snow'} />
    </button>
  );
}

/** Snow along the top of the card it is put in, and frost in two of its corners: the top right one, and less of it in the bottom left. */
function Drift({ seed, frost }: { seed: number; frost: ReactNode }) {
  const ref = useRef<SVGSVGElement>(null);
  const [snow, setSnow] = useState('');
  useLayoutEffect(() => {
    const card = ref.current!.parentElement!;
    const draw = () => setSnow(outline(card.offsetWidth, seed, parseFloat(getComputedStyle(card).borderTopLeftRadius)));
    draw();
    const sized = new ResizeObserver(draw);
    sized.observe(card);
    return () => sized.disconnect();
  }, [seed]);
  return (
    <>
      <svg className="frost" aria-hidden="true">
        <svg x="100%" overflow="visible">
          {frost}
        </svg>
        <svg y="100%" overflow="visible">
          <g transform="scale(-0.6)">{frost}</g>
        </svg>
      </svg>
      <svg ref={ref} className="drift" aria-hidden="true">
        <path d={snow} />
      </svg>
    </>
  );
}

/** The frost of one corner, the same on every card. */
function frosted() {
  const { needles, twigs, grains } = ice(5);
  return (
    <>
      <path d={needles} strokeWidth="0.6" />
      <path d={twigs} strokeWidth="0.4" />
      <path d={grains} strokeWidth="1.2" strokeOpacity="0.4" />
    </>
  );
}

/** A page's cards, less those in its dialogs and in a running quiz. */
const CARDS = 'main :is(.tile, .kn-game-round):not(dialog *, .quiz *)';

/** The cards with snow on them, on the page as it is now: those of the top row. Home's first two have it on a phone too, where one is over the other. */
function snowed(): Element[] {
  const cards = [...document.querySelectorAll(CARDS)].map((card) => ({ card, box: card.getBoundingClientRect() })).filter(({ box }) => box.width);
  const boxes = cards.map(({ box }) => box);
  return cards.filter(({ card, box }) => !covered(box, boxes) || card.matches('.home-top > *')).map(({ card }) => card);
}

/**
 * The snow on whichever page is open, while it snows: flakes behind it, and snow on its top cards. The app has it once,
 * so none of its pages has to know about it, and the flakes go on while she moves between them. A screen before the app
 * has its own.
 */
export function Snow() {
  return useSnow() ? <Snowing /> : null;
}

function Snowing() {
  const [cards, setCards] = useState<Element[]>([]);
  const [frost] = useState(frosted);
  useLayoutEffect(() => {
    const look = () => {
      const next = snowed();
      setCards((now) => (next.length === now.length && next.every((card, i) => card === now[i]) ? now : next));
    };
    look();
    const root = document.getElementById('root')!;
    // A card that comes or goes, or a page that opens, is painted with its snow on, not a moment before it.
    const changed = new MutationObserver(() => flushSync(look));
    changed.observe(root, { childList: true, subtree: true });
    // A window made wider or narrower, or text that grows, can move a card under another one.
    const sized = new ResizeObserver(look);
    sized.observe(root);
    return () => {
      changed.disconnect();
      sized.disconnect();
    };
  }, []);
  return (
    <>
      <Fall />
      {cards.map((card, i) => createPortal(<Drift seed={1 + 3 * i} frost={frost} />, card, String(i)))}
    </>
  );
}
