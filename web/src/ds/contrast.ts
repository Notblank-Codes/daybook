// WCAG 2.x contrast helpers (used by tests and the styleguide).
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function channel(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
export function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Pairs that must pass: [foreground, background, minimum ratio]. 4.5 for text, 3 for icons and control edges. */
export const REQUIRED_PAIRS: [string, string, number][] = [
  ...['text-primary', 'text-secondary', 'text-tertiary', 'accent', 'danger', 'do', 'buy', 'plan', 'journal'].flatMap(
    (fg) => ['bg', 'surface-1', 'surface-2'].map((bg) => [fg, bg, 4.5] as [string, string, number]),
  ),
  ['on-accent', 'accent', 4.5],
  ['accent', 'accent-soft', 4.5],
  ['text-primary', 'accent-soft', 4.5],
  ['warning', 'warning-soft', 4.5],
  ['danger', 'danger-soft', 4.5],
  ['warning', 'surface-1', 4.5],
  ...['bg', 'surface-1', 'surface-2'].flatMap((bg) =>
    ['control-border', 'star'].map((fg) => [fg, bg, 3] as [string, string, number]),
  ),
];
