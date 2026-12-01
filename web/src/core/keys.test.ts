import { describe, expect, it } from 'vitest';
import { commandFor, moveIndex } from './keys';

describe('keyboard shortcuts', () => {
  it('maps the single keys', () => {
    expect(commandFor({ key: 'n' }, false)).toEqual({ kind: 'capture' });
    expect(commandFor({ key: '/' }, false)).toEqual({ kind: 'capture' });
    expect(commandFor({ key: 'j' }, false)).toEqual({ kind: 'move', by: 1 });
    expect(commandFor({ key: 'K', shiftKey: true }, false)).toEqual({ kind: 'move', by: -1 });
    expect(commandFor({ key: 'x' }, false)).toEqual({ kind: 'complete' });
    expect(commandFor({ key: 'f' }, false)).toEqual({ kind: 'focus' });
    expect(commandFor({ key: 'e' }, false)).toEqual({ kind: 'edit' });
    expect(commandFor({ key: '3' }, false)).toEqual({ kind: 'tab', index: 2 });
    expect(commandFor({ key: '5' }, false)).toBeNull();
    expect(commandFor({ key: '?' }, false)).toEqual({ kind: 'help' });
  });
  it('Cmd/Ctrl combos', () => {
    expect(commandFor({ key: 'k', metaKey: true }, false)).toEqual({ kind: 'search' });
    expect(commandFor({ key: 'k', ctrlKey: true }, false)).toEqual({ kind: 'search' });
    expect(commandFor({ key: 'z', metaKey: true }, false)).toEqual({ kind: 'undo' });
    expect(commandFor({ key: 'z', metaKey: true, shiftKey: true }, false)).toBeNull();
    expect(commandFor({ key: 'x', metaKey: true }, false)).toBeNull(); // Cmd+X stays cut
    expect(commandFor({ key: '1', metaKey: true }, false)).toBeNull();
  });
  it('typing in a field only lets Cmd+K through', () => {
    expect(commandFor({ key: 'x' }, true)).toBeNull();
    expect(commandFor({ key: 'z', metaKey: true }, true)).toBeNull(); // native text undo
    expect(commandFor({ key: 'k', metaKey: true }, true)).toEqual({ kind: 'search' });
  });
  it('moves the selection within bounds', () => {
    expect(moveIndex(-1, 1, 3)).toBe(0);
    expect(moveIndex(-1, -1, 3)).toBe(2);
    expect(moveIndex(0, -1, 3)).toBe(0);
    expect(moveIndex(2, 1, 3)).toBe(2);
    expect(moveIndex(1, 1, 3)).toBe(2);
    expect(moveIndex(5, 1, 3)).toBe(0);
    expect(moveIndex(0, 1, 0)).toBe(-1);
  });
});
