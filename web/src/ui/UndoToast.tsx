import { useEffect, useState } from 'react';
import { Toast } from '../ds/components';
import { onUndoChange, runUndo, UNDO_MS, type UndoEntry } from '../data/undo';
import { takeUpdatedFlag } from '../data/update';

/** One undo toast for the whole app: bottom, above the tab bar, overlays without moving content. */
export function UndoToast() {
  const [e, setE] = useState<UndoEntry | null>(null);
  const [updated, setUpdated] = useState(false);
  useEffect(() => onUndoChange(setE), []);
  // After the app reloaded itself into a new version, say so once.
  useEffect(() => {
    if (!takeUpdatedFlag()) return;
    setUpdated(true);
    const t = setTimeout(() => setUpdated(false), 3000);
    return () => clearTimeout(t);
  }, []);
  if (!e) return updated ? <Toast message="Daybook is up to date" seconds={3} /> : null;
  return <Toast key={e.id} message={e.message} action="Undo" onAction={runUndo} seconds={UNDO_MS / 1000} />;
}
