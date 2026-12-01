// Ask a screen to open something (from search). The request waits until that screen reads it,
// so it works whether the screen is already showing or about to mount.
type Kind = 'plan' | 'journal';
const pending: Partial<Record<Kind, string>> = {};

export function requestOpen(kind: Kind, value: string) {
  pending[kind] = value;
  dispatchEvent(new CustomEvent('daybook:open', { detail: kind }));
}

export function takeOpen(kind: Kind): string | null {
  const v = pending[kind] ?? null;
  delete pending[kind];
  return v;
}

/** Subscribe a mounted screen; calls back with the value whenever one arrives for it. */
export function onOpen(kind: Kind, fn: (value: string) => void) {
  const h = (e: Event) => {
    if ((e as CustomEvent).detail !== kind) return;
    const v = takeOpen(kind);
    if (v) fn(v);
  };
  addEventListener('daybook:open', h);
  return () => removeEventListener('daybook:open', h);
}
