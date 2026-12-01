// Row swipe on phones: right = done, left = later (tomorrow) or remove for Buy rows.
export const SWIPE_START = 10; // px of sideways travel before a swipe takes over from scrolling
export const SWIPE_ARM = 0.35; // fraction of the row width that commits the action
export const SWIPE_ARM_MAX = 140; // ...or this many px, whichever is smaller

/** Does this movement start a sideways swipe (rather than a scroll or a tap)? */
export function isSwipe(dx: number, dy: number): boolean {
  return Math.abs(dx) >= SWIPE_START && Math.abs(dx) > Math.abs(dy) * 1.5;
}

/** Which action a release at dx would run, if any. */
export function swipeAction(dx: number, width: number): 'right' | 'left' | null {
  const arm = Math.min(width * SWIPE_ARM, SWIPE_ARM_MAX);
  if (dx >= arm) return 'right';
  if (dx <= -arm) return 'left';
  return null;
}

/** Rubber-band past the arm point so the row never flies off. */
export function swipeOffset(dx: number, width: number): number {
  const arm = Math.min(width * SWIPE_ARM, SWIPE_ARM_MAX);
  const a = Math.abs(dx);
  const out = a <= arm ? a : arm + (a - arm) * 0.3;
  return Math.sign(dx) * out;
}
