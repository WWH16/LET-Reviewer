import { Icon, type IconName } from './Icon';

/** A tile's colour says what a thing is, as on Home and on every screen: plum a quiz, olive a mock exam, coral the rest. */
export type Tone = 'coral' | 'plum' | 'olive';

const TONE: Record<Tone, string> = { coral: '', plum: ' kn-icon-tile--plum', olive: ' kn-icon-tile--olive' };

/** Kiln's icon tile: an icon on a soft square of its tone. Decorative, like the icon: the words beside it say the same. */
export function IconTile({ icon, tone = 'coral' }: { icon: IconName; tone?: Tone }) {
  return (
    <span className={`kn-icon-tile${TONE[tone]}`}>
      <Icon name={icon} />
    </span>
  );
}
