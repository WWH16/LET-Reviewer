import './snow.css';

/** What each day of a streak adds to the snowman, in order. */
export const PARTS = ['a snowball', 'a head', 'a face', 'a carrot nose', 'arms', 'a scarf', 'a graduation cap'];

/** The streak as a snowman: one more part for each day in a row. It is a picture only: the card has the same in words. */
export function Snowman({ day }: { day: number }) {
  if (day < 1) return null;
  return (
    <svg className="snowman" viewBox="-14 8 92 84" aria-hidden="true">
      <radialGradient id="snowball" cx="0.36" cy="0.3" r="0.78">
        <stop offset="0.62" stopColor="var(--snow)" />
        <stop offset="1" stopColor="var(--snow-shade)" />
      </radialGradient>
      {/* On a phone it stands inside its card, so there it has snow of its own to stand on. */}
      <path className="mound" d="M-13 90Q-6 80.5 12 80 32 74 52 79.5 70 80.5 77 90Z" />
      {day >= 5 && (
        <g className="twig">
          <path d="M15 54 4 44M8 47.6 3 50M7 46.7 6.5 41" />
          <path d="M49 54 60 43M55.5 47.5 61 49M57 46 56.5 40" />
        </g>
      )}
      <circle className="ball" fill="url(#snowball)" cx="32" cy="64" r="18.5" />
      {day >= 2 && <circle className="ball" fill="url(#snowball)" cx="32" cy="37" r="13" />}
      {day >= 3 && (
        <g className="coal">
          <circle cx="27.5" cy="34" r="1.7" />
          <circle cx="37" cy="34" r="1.7" />
          <path d="M27 41.5Q32 45.5 37.5 41.2" />
          <circle cx="32" cy="58.5" r="1.5" />
          <circle cx="32" cy="65" r="1.5" />
        </g>
      )}
      {day >= 4 && <path className="carrot" d="M31.5 36.2 42.5 38.8 31.8 39.8Z" />}
      {day >= 6 && (
        <g className="scarf">
          <path d="M20.5 45.5Q32 52.5 43.5 45.5L44.5 49.5Q32 57 19.5 49.5Z" />
          <path d="M37.5 51 43.5 49.5 46 62.5 40 63.5Z" />
        </g>
      )}
      {day >= 7 && (
        <g className="cap">
          <path d="M23 22.5V29Q32 33.5 41 29V22.5Z" />
          <path d="M32 11 52 19.5 32 28 12 19.5Z" />
          <path className="tassel" d="M32 19.5 47.5 22.5V31" />
          <circle className="tassel-end" cx="47.5" cy="32.2" r="1.8" />
        </g>
      )}
    </svg>
  );
}
