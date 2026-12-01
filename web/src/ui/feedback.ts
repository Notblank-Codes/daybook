// Small, satisfying feedback. Android vibrates; iPhone Safari has no vibration API, so
// there the animation carries the moment.
export function haptic(kind: 'light' | 'done' = 'light') {
  try {
    navigator.vibrate?.(kind === 'done' ? [8, 40, 14] : 6);
  } catch {
    /* not supported */
  }
}
