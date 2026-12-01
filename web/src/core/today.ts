// Small rules for the Today screen, kept pure so they're tested.
export const HINT_UNTIL = 10; // stop teaching the capture syntax after this many captures

export function isTodayEmpty(counts: { focus: number; due: number; waiting: number; anytime: number; upcoming: number; someday: number; done: number }) {
  return Object.values(counts).every((n) => n === 0);
}

export function showCaptureHint(totalCaptured: number) {
  return totalCaptured < HINT_UNTIL;
}
