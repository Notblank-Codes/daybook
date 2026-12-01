import { describe, expect, it } from 'vitest';
import { dropIndex, moveItem, positionWrites, progress } from './order';

describe('step order', () => {
  it('moves an element', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(['a', 'b'], 1, 9)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
  });
  it('writes only changed positions', () => {
    expect(positionWrites([{ id: 'a', position: 1 }, { id: 'c', position: 3 }, { id: 'b', position: 2 }])).toEqual([
      { id: 'c', position: 2 },
      { id: 'b', position: 3 },
    ]);
    expect(positionWrites([{ id: 'x', position: null }, { id: 'y' }])).toEqual([
      { id: 'x', position: 1 },
      { id: 'y', position: 2 },
    ]);
  });
  it('finds the drop slot', () => {
    expect(dropIndex(5, [10, 30, 50])).toBe(0);
    expect(dropIndex(35, [10, 30, 50])).toBe(2);
    expect(dropIndex(99, [10, 30, 50])).toBe(3);
  });
  it('measures progress', () => {
    expect(progress([])).toBe(0);
    expect(progress([{ status: 'done' }, { status: 'open' }, { status: 'done' }, { status: 'open' }])).toBe(0.5);
  });
});
