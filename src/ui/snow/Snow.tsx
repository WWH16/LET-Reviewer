// The app's Christmas snow. It is all decoration: hidden from screen readers, and nothing in it takes a click.
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { dayKey } from '../../domain/dates';
import { btn } from '../btn';
import { Icon } from '../Icon';
import { inSeason, showSnow, useSnow } from './season';
import { covered, fern, outline, seeded } from './shape';
import './snow.css';

/** Seconds the slowest flake takes to fall. */
const SLOWEST = 34;

/** Flakes behind the page. CSS moves them, so no script runs while they fall. */
export function Fall({ flakes }: { flakes: number }) {
  // With this seed no part of the page is without a near one.
  const rand = seeded(405);
  return (
    <div className="fall" aria-hidden="true">
      {Array.from({ length: flakes }, (_, i) => {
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
              width: `${(near * near * (crystal ? 12 : 5.6) + (crystal ? 0 : 2.4)).toFixed(1)}px`,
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

/** The square the frost is drawn in. `snow.css` sets how large it is on a card. */
const FROST = 120;

/** Snow along the top of the card it is put in, and a little frost in the corner under it. */
function Drift({ deep, seed, frost }: { deep: number; seed: number; frost: ReturnType<typeof fern> }) {
  const ref = useRef<SVGSVGElement>(null);
  const [snow, setSnow] = useState('');
  useLayoutEffect(() => {
    const card = ref.current!.parentElement!;
    const draw = () => setSnow(outline(card.offsetWidth, deep, seed, parseFloat(getComputedStyle(card).borderTopLeftRadius)));
    draw();
    const sized = new ResizeObserver(draw);
    sized.observe(card);
    return () => sized.disconnect();
  }, [deep, seed]);
  return (
    <>
      <svg className="frost" viewBox={`0 0 ${FROST} ${FROST}`} fill="none" stroke={`url(#frost-${seed})`} aria-hidden="true">
        {/* Strong in the corner, where no words are; faint from there on, where some can be; and nothing where it ends. */}
        <radialGradient id={`frost-${seed}`} gradientUnits="userSpaceOnUse" cx={FROST} cy="0" r={FROST}>
          <stop offset="0" stopColor="var(--frost)" />
          <stop offset="0.3" stopColor="var(--frost)" className="frost-far" />
          <stop offset="1" stopColor="var(--frost)" stopOpacity="0" />
        </radialGradient>
        <path d={`M0 0H${FROST}V${FROST}H0Z`} fill={`url(#frost-${seed})`} fillOpacity="0.25" stroke="none" />
        <path d={frost.stems} />
        <path d={frost.needles} strokeWidth="0.65" />
      </svg>
      <svg ref={ref} className="drift" aria-hidden="true">
        <linearGradient id={`snow-${seed}`} gradientUnits="userSpaceOnUse" x2="0" y1={-deep} y2="5">
          <stop offset="0.3" stopColor="var(--snow)" />
          <stop offset="1" stopColor="var(--snow-low)" />
        </linearGradient>
        <path d={snow} className="drift-cast" />
        <path d={snow} className="drift-snow" fill={`url(#snow-${seed})`} />
      </svg>
    </>
  );
}

/** Pixels of snow at the deepest, and on a card with another one close above it. */
const DEEP = 13;
const UNDER = 8;

/** A page's cards, less those in its dialogs and in a running quiz. */
const CARDS = 'main :is(.tile, .kn-game-round):not(dialog *, .quiz *)';

type Snowed = [card: Element, deep: number];

/** The cards with snow on them, on the page as it is now: those of the top row. Home's first two have it on a phone too, where one is over the other. */
function snowed(): Snowed[] {
  const cards = [...document.querySelectorAll(CARDS)].map((card) => ({ card, box: card.getBoundingClientRect() })).filter(({ box }) => box.width);
  const boxes = cards.map(({ box }) => box);
  return cards.flatMap(({ card, box }): Snowed[] => (!covered(box, boxes) ? [[card, DEEP]] : card.matches('.home-top > *') ? [[card, UNDER]] : []));
}

/**
 * The snow on whichever page is open, while it snows: flakes behind it, and snow on its top cards. The app has it once,
 * so none of its pages has to know about it, and the flakes go on while she moves between them. A screen before the app
 * has its own.
 */
export function Snow({ flakes = 30 }: { flakes?: number }) {
  return useSnow() ? <Snowing flakes={flakes} /> : null;
}

function Snowing({ flakes }: { flakes: number }) {
  const [cards, setCards] = useState<Snowed[]>([]);
  const [frost] = useState(() => fern(FROST, 5));
  useLayoutEffect(() => {
    const look = () => {
      const next = snowed();
      setCards((now) => (next.length === now.length && next.every(([card, deep], i) => card === now[i][0] && deep === now[i][1]) ? now : next));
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
      <Fall flakes={flakes} />
      {cards.map(([card, deep], i) => createPortal(<Drift deep={deep} seed={1 + 3 * i} frost={frost} />, card, String(i)))}
    </>
  );
}
