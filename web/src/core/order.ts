// Manual ordering of plan steps. After a move, every step gets position 1..n, so the order is
// simple, stable and syncs as plain numbers (only rows whose position changed are written).

/** The list with the element at `from` moved to `to`. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const out = list.slice();
  if (from < 0 || from >= out.length) return out;
  const [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, x);
  return out;
}

/** Positions to write after reordering: only those that differ from what's stored. */
export function positionWrites(ordered: { id: string; position?: number | null }[]): { id: string; position: number }[] {
  return ordered.map((s, i) => ({ id: s.id, position: i + 1, old: s.position })).filter((w) => w.old !== w.position).map(({ id, position }) => ({ id, position }));
}

/** Index a dragged row should land on, from the pointer's y and the other rows' vertical middles. */
export function dropIndex(y: number, middles: number[]): number {
  let i = 0;
  while (i < middles.length && y > middles[i]) i++;
  return i;
}

/** Share of steps done, 0..1 (0 for no steps). */
export function progress(steps: { status?: string | null }[]): number {
  return steps.length ? steps.filter((s) => s.status === 'done').length / steps.length : 0;
}
