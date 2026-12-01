import { useEffect, useState } from 'react';
import { Toast } from '../ds/components';
import { onUndoChange, runUndo, UNDO_MS, type UndoEntry } from '../data/undo';

/** One undo toast for the whole app: bottom, above the tab bar, overlays without moving content. */
export function UndoToast() {
  const [e, setE] = useState<UndoEntry | null>(null);
  useEffect(() => onUndoChange(setE), []);
  if (!e) return null;
  return <Toast key={e.id} message={e.message} action="Undo" onAction={runUndo} seconds={UNDO_MS / 1000} />;
}
