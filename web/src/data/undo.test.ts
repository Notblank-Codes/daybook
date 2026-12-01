import { describe, expect, it, vi } from 'vitest';
vi.mock('./db', () => ({ db: {} }));
import { changedColumns, dismissUndo, offerUndo, onUndoChange, runUndo, UNDO_MS } from './undo';

describe('undo', () => {
  it('finds only the columns that changed', () => {
    const before = { id: 'a', status: 'open', completed_at: null, title: 'x', updated_at: '1' };
    const after = { id: 'a', status: 'done', completed_at: '2026', title: 'x', updated_at: '2' };
    expect(changedColumns(before, after)).toEqual(['status', 'completed_at']);
  });

  it('treats a soft delete as a single-column change', () => {
    expect(changedColumns({ id: 'a', deleted_at: null }, { id: 'a', deleted_at: 'now' })).toEqual(['deleted_at']);
  });

  it('offers undo for 5 seconds, then disappears', () => {
    vi.useFakeTimers();
    const seen: (string | null)[] = [];
    const off = onUndoChange((e) => seen.push(e?.message ?? null));
    offerUndo('Deleted', async () => {});
    vi.advanceTimersByTime(UNDO_MS - 1);
    expect(seen).toEqual(['Deleted']);
    vi.advanceTimersByTime(1);
    expect(seen).toEqual(['Deleted', null]);
    off();
    vi.useRealTimers();
  });

  it('runs the undo once and clears the toast', async () => {
    const fn = vi.fn(async () => {});
    offerUndo('Let go', fn);
    await runUndo();
    await runUndo();
    expect(fn).toHaveBeenCalledTimes(1);
    dismissUndo();
  });

  it('a newer action replaces the older toast', async () => {
    const a = vi.fn(async () => {});
    const b = vi.fn(async () => {});
    offerUndo('A', a);
    offerUndo('B', b);
    await runUndo();
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });
});
