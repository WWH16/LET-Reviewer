// A button that goes away takes the focus with it, and a keyboard then starts again at the top of the page. These say
// where the focus goes instead.

/** To the page's heading. It scrolls nothing, for whoever pressed with a finger. */
export const focusHeading = () => document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });

/** Off a button whose row is about to go: to the same button in the next row, else in the one before, else to the heading. */
export function leaveRow(button: HTMLElement) {
  const row = button.closest('li');
  const at = row ? [...row.querySelectorAll('button')].indexOf(button as HTMLButtonElement) : 0;
  const same = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelectorAll('button')[at];
  if (same) same.focus();
  else focusHeading();
}
