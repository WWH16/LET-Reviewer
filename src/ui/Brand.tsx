/** The logo and the app's name, in the header and on the sign-in screen. */
export function Brand() {
  return (
    <>
      <span className="kn-brand__mark" aria-hidden="true">
        {/* The logo's small cut: an L and a P sharing one stem, the P's bowl a shaded answer bubble. */}
        <svg viewBox="30 57 160 178" fill="currentColor">
          <path d="M42 69H82V183H178V223H42Z" />
          <circle cx="126" cy="119" r="50" />
        </svg>
      </span>
      <span>
        LET <span className="kn-brand__light">Prep</span>
      </span>
    </>
  );
}
