import { Icon, type IconName } from './Icon';

/**
 * A tile's colour: plum marks a quiz and olive a mock exam, as on Home. Anything else is coral,
 * or, in a row of other things like the Settings pages, the three mixed so each stands apart.
 * `pass`, `low` and `none` say how it went instead, in the colours the scores use.
 */
export type Tone = 'coral' | 'plum' | 'olive' | 'pass' | 'low' | 'none';

const TONE: Record<Tone, string> = {
  coral: '',
  plum: ' kn-icon-tile--plum',
  olive: ' kn-icon-tile--olive',
  pass: ' is-pass',
  low: ' is-low',
  none: ' is-none',
};

/** Kiln's icon tile: an icon on a soft square of its tone. Decorative, like the icon: the words beside it say the same. */
export function IconTile({ icon, tone = 'coral' }: { icon: IconName; tone?: Tone }) {
  return (
    <span className={`kn-icon-tile${TONE[tone]}`}>
      <Icon name={icon} />
    </span>
  );
}
