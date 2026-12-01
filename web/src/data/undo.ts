// Undo for anything that changes or removes a row. Before the change we read the row; undo
// writes back only the columns that changed, so it never clobbers unrelated edits.
import { db } from './db';

export type Table = 'items' | 'plans' | 'journal_entries';
type Row = Record<string, unknown>;

/** Columns whose value differs between two snapshots of the same row (id and updated_at ignored). */
export function changedColumns(before: Row, after: Row): string[] {
  return Object.keys(before).filter((k) => k !== 'id' && k !== 'updated_at' && /^[a-z_]+$/.test(k) && before[k] !== after[k]);
}

// ---- A tiny store for the single undo toast. ----
export interface UndoEntry {
  id: number;
  message: string;
  undo: () => Promise<void>;
}
let current: UndoEntry | null = null;
const listeners = new Set<(e: UndoEntry | null) => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
export const UNDO_MS = 5000;

export function onUndoChange(fn: (e: UndoEntry | null) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function emit() {
  for (const l of listeners) l(current);
}

export function offerUndo(message: string, undo: () => Promise<void>) {
  current = { id: Date.now() + Math.random(), message, undo };
  clearTimeout(timer);
  timer = setTimeout(dismissUndo, UNDO_MS);
  emit();
}
export function dismissUndo() {
  current = null;
  clearTimeout(timer);
  emit();
}
export async function runUndo() {
  const e = current;
  dismissUndo();
  await e?.undo();
}

/** Run a change to one row and offer a 5-second undo that restores exactly what changed. */
export async function withUndo<T>(
  table: Table,
  id: string,
  message: string | ((result: T) => string),
  change: () => Promise<T>,
  alsoUndo?: (result: T) => Promise<void>, // e.g. remove the next copy a repeating item made
) {
  const before = await db.getOptional<Row>(`SELECT * FROM ${table} WHERE id = ?`, [id]);
  const result = await change();
  if (!before) return;
  const after = (await db.getOptional<Row>(`SELECT * FROM ${table} WHERE id = ?`, [id])) ?? {};
  const cols = changedColumns(before, after);
  if (!cols.length) return;
  offerUndo(typeof message === 'function' ? message(result) : message, async () => {
    await alsoUndo?.(result);
    await db.execute(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [
      ...cols.map((c) => before[c]),
      new Date().toISOString(),
      id,
    ]);
  });
}
