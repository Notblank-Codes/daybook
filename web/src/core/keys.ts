// Keyboard shortcuts (Mac and any keyboard). Pure mapping from a key event to a command, so it
// can be tested; ui/useShortcuts.ts carries the commands out.
export type Command =
  | { kind: 'capture' }
  | { kind: 'move'; by: 1 | -1 }
  | { kind: 'complete' }
  | { kind: 'focus' }
  | { kind: 'edit' }
  | { kind: 'tab'; index: number }
  | { kind: 'search' }
  | { kind: 'undo' }
  | { kind: 'help' }
  | { kind: 'clear' };

export interface KeyLike {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

/** `typing` is true when focus is in a text field: then only Cmd/Ctrl+K reaches us. */
export function commandFor(e: KeyLike, typing: boolean): Command | null {
  const mod = !!(e.metaKey || e.ctrlKey);
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (mod && !e.altKey && k === 'k') return { kind: 'search' };
  if (typing) return null;
  if (mod && !e.altKey && !e.shiftKey && k === 'z') return { kind: 'undo' };
  if (mod || e.altKey) return null;
  switch (k) {
    case 'n':
    case '/':
      return { kind: 'capture' };
    case 'j':
    case 'ArrowDown':
      return { kind: 'move', by: 1 };
    case 'k':
    case 'ArrowUp':
      return { kind: 'move', by: -1 };
    case 'x':
      return { kind: 'complete' };
    case 'f':
      return { kind: 'focus' };
    case 'e':
    case 'Enter':
      return { kind: 'edit' };
    case '1':
    case '2':
    case '3':
    case '4':
      return { kind: 'tab', index: Number(k) - 1 };
    case '?':
      return { kind: 'help' };
    case 'Escape':
      return { kind: 'clear' };
  }
  return null;
}

/** Next selected row index, clamped to the list. No selection yet: down picks the first, up the last. */
export function moveIndex(current: number, by: 1 | -1, count: number): number {
  if (count === 0) return -1;
  if (current < 0 || current >= count) return by === 1 ? 0 : count - 1;
  return Math.min(count - 1, Math.max(0, current + by));
}

export const SHORTCUTS: [string, string][] = [
  ['N  or  /', 'Add something'],
  ['J  K', 'Move down, up'],
  ['X', 'Mark done'],
  ['F', 'Focus today'],
  ['E  or  Enter', 'Open'],
  ['1 – 4', 'Today, Buy, Plans, Journal'],
  ['⌘K', 'Search'],
  ['⌘Z', 'Undo'],
  ['?', 'This list'],
];
