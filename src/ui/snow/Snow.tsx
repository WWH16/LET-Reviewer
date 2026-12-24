// The app's Christmas snow. It is all decoration: hidden from screen readers, and nothing in it takes a click.
import { dayKey } from '../../domain/dates';
import { btn } from '../btn';
import { Icon } from '../Icon';
import { inSeason, showSnow, useSnow } from './season';
import './snow.css';

const FLAKES = 30;
/** Seconds the slowest flake takes to fall. */
const SLOWEST = 34;

/** Flakes behind the page. CSS moves them, so no script runs while they fall. */
function Fall() {
  return (
    <div className="fall" aria-hidden="true">
      {Array.from({ length: FLAKES }, (_, i) => {
        // Spread by the golden ratio: even, and never in rows. Near flakes are larger, brighter and faster.
        const near = (i * 0.382 + 0.2) % 1;
        const time = SLOWEST * (1 - near * 0.44);
        const sway = 3.6 + ((i * 0.77) % 1) * 3;
        return (
          <i
            key={i}
            style={{
              left: `${((i * 61.803 + 7) % 100).toFixed(2)}%`,
              width: `${(1.8 + near * near * 3).toFixed(1)}px`,
              opacity: 0.4 + near * 0.55,
              animationDuration: `${time.toFixed(1)}s, ${sway.toFixed(1)}s`,
              // Each starts part of the way down, so the page opens in the middle of the snow.
              animationDelay: `-${(((i * 0.755) % 1) * time).toFixed(1)}s, -${(((i * 0.57) % 1) * sway).toFixed(1)}s`,
            }}
          />
        );
      })}
    </div>
  );
}

/**
 * One icon button in the header, while it is the season. Like the theme's beside it, its name and its tooltip say what a
 * press does next. Snow moves by itself, so every page that has it has this button too.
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

/** The snow on whichever page is open. It belongs to the app, not to a page, so it goes on while she moves between them. */
export function Snow() {
  return <Fall />;
}
