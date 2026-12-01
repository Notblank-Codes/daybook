import { useState } from 'react';
import type { Row } from './ItemRow';
import { setDue, setStatus, softDelete, updateItemText, setPrice, setFocus } from '../data/actions';
import { addDays, today } from '../core/dates';

/** Bottom sheet for one item: rename, move, park, or let go. */
export function ItemSheet({ item, onClose }: { item: Row; onClose: () => void }) {
  const [title, setTitle] = useState(item.title ?? '');
  const [price, setPriceText] = useState(item.price_minor != null ? String(item.price_minor / 100) : '');
  const t = today();

  async function act(fn: () => Promise<unknown>) {
    if (title.trim() && title.trim() !== item.title) await updateItemText(item.id, title.trim());
    await fn();
    onClose();
  }

  async function saveAndClose() {
    await act(async () => {
      if (item.type === 'buy') {
        const n = parseFloat(price.replace(/[₦,\s]/g, ''));
        const minor = isNaN(n) ? null : Math.round(n * 100);
        if (minor !== item.price_minor) await setPrice(item.id, minor);
      }
    });
  }

  return (
    <div className="sheet-backdrop" onClick={saveAndClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Edit item">
        <input
          className="sheet-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && saveAndClose()}
        />
        {item.type === 'buy' ? (
          <label className="sheet-field">
            <span>Price ₦</span>
            <input inputMode="decimal" value={price} onChange={(e) => setPriceText(e.target.value)} placeholder="optional" />
          </label>
        ) : (
          <>
            <div className="sheet-grid">
              <button onClick={() => act(() => setDue(item.id, t))}>Today</button>
              <button onClick={() => act(() => setDue(item.id, addDays(t, 1)))}>Tomorrow</button>
              <label className="sheet-date">
                Pick a date
                <input type="date" onChange={(e) => e.target.value && act(() => setDue(item.id, e.target.value))} />
              </label>
              <button onClick={() => act(() => setDue(item.id, null))}>No date</button>
              <button onClick={() => act(() => setFocus(item.id, !item.focused_on))}>
                {item.focused_on ? 'Unfocus' : 'Focus today'}
              </button>
              <button onClick={() => act(() => setStatus(item.id, 'someday'))}>Someday</button>
            </div>
            <button className="sheet-letgo" onClick={() => act(() => setStatus(item.id, 'let_go'))}>
              Let it go. That's fine.
            </button>
          </>
        )}
        <div className="sheet-foot">
          <button className="link-danger" onClick={() => act(() => softDelete('items', item.id))}>
            Delete
          </button>
          <button className="btn" onClick={saveAndClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
