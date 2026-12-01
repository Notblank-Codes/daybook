import { useEffect, useRef, useState } from 'react';
import type { Row } from './ItemRow';
import { setDue, setStatus, softDelete, updateItemText, setFocus, setDone, updateBuy } from '../data/actions';
import { withUndo } from '../data/undo';
import { addDays, today } from '../core/dates';
import { joinQuantity, lineTotal, readNaira, splitQuantity, type PriceBasis } from '../core/buy';
import { formatNaira } from '../core/parse';
import { Segmented } from '../ds/components';

/** Bottom sheet for one item, done or not: rename, move, park, let go, delete (all undoable). */
export function ItemSheet({ item, onClose }: { item: Row; onClose: () => void }) {
  const [title, setTitle] = useState(item.title ?? '');
  const t = today();
  const done = item.status === 'done';
  const isBuy = item.type === 'buy';

  // Buy fields. Old rows keep "2 bags" in quantity; split it for editing.
  const q0 = item.unit ? { qty: item.quantity ? parseFloat(item.quantity) : null, unit: item.unit } : splitQuantity(item.quantity);
  const [qty, setQty] = useState(q0.qty != null && !isNaN(q0.qty) ? String(q0.qty) : '');
  const [unit, setUnit] = useState(q0.unit ?? '');
  const [price, setPriceText] = useState(item.price_minor != null ? String(item.price_minor / 100) : '');
  const [basis, setBasis] = useState<PriceBasis>(item.price_basis === 'unit' ? 'unit' : 'total');
  const [group, setGroup] = useState(item.list_group ?? '');
  const priceMinor = readNaira(price);
  const qtyNum = qty.trim() ? parseFloat(qty.replace(',', '.')) : null;

  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && saveAndClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  useEffect(() => {
    // Keyboard users (Mac) land in the sheet; on phones we don't pop the keyboard uninvited.
    if (matchMedia('(pointer: fine)').matches) sheet.current?.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
  }, []);

  async function saveFields() {
    const name = title.trim() || item.title || '';
    if (isBuy) {
      const pm = priceMinor === undefined ? item.price_minor : priceMinor;
      const quantity = qtyNum != null && !isNaN(qtyNum) ? String(qtyNum) : null;
      const changed =
        name !== item.title || quantity !== (q0.qty != null ? String(q0.qty) : null) || (unit.trim() || null) !== (q0.unit || null) ||
        pm !== item.price_minor || basis !== (item.price_basis === 'unit' ? 'unit' : 'total') || (group.trim() || null) !== (item.list_group || null);
      if (changed)
        await updateBuy(item.id, { title: name, quantity, unit: unit.trim() || null, priceMinor: pm ?? null, priceBasis: basis, group: group.trim() || null });
    } else if (name !== item.title) await updateItemText(item.id, name);
  }

  async function act(fn: () => Promise<unknown>) {
    await saveFields();
    await fn();
    onClose();
  }
  async function saveAndClose() {
    await saveFields();
    onClose();
  }
  const undoable = (msg: string, fn: () => Promise<unknown>) => act(() => withUndo('items', item.id, msg, fn));

  return (
    <div className="sheet-backdrop" onClick={saveAndClose}>
      <div className="sheet" ref={sheet} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Edit ${item.title}`}>
        <input
          className="sheet-title"
          aria-label="Name"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && saveAndClose()}
        />

        {done && (
          <button className="sheet-wide" onClick={() => act(() => setDone(item.id, false))}>
            Mark not done
          </button>
        )}

        {isBuy ? (
          <div className="buy-fields">
            <label className="field">
              <span>Quantity</span>
              <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="2" />
            </label>
            <label className="field">
              <span>Unit</span>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="bags, kg, packs" />
            </label>
            <label className="field field-wide">
              <span>Price ₦</span>
              <input inputMode="decimal" value={price} onChange={(e) => setPriceText(e.target.value)} placeholder="45k or 45,000" aria-invalid={priceMinor === undefined} />
            </label>
            <div className="field field-wide">
              <span id="basis-label">The price is</span>
              <Segmented
                label="The price is"
                value={basis}
                onChange={setBasis}
                options={[
                  { value: 'total', label: 'For all of it' },
                  { value: 'unit', label: 'For each one' },
                ]}
              />
              {priceMinor != null && priceMinor !== undefined && (
                <span className="field-note">
                  Line total {formatNaira(lineTotal(priceMinor, joinQuantity(qtyNum, ''), basis))}
                </span>
              )}
            </div>
            <label className="field field-wide">
              <span>Category or store</span>
              <input value={group} onChange={(e) => setGroup(e.target.value)} placeholder="e.g. Market, Shoprite, Pharmacy" />
            </label>
          </div>
        ) : (
          !done && (
            <>
              <div className="sheet-grid">
                <button onClick={() => act(() => setDue(item.id, t))}>Today</button>
                <button onClick={() => act(() => setDue(item.id, addDays(t, 1)))}>Tomorrow</button>
                <label className="sheet-date">
                  Pick a date
                  <input type="date" onChange={(e) => e.target.value && act(() => setDue(item.id, e.target.value))} />
                </label>
                <button onClick={() => act(() => setDue(item.id, null))}>No date</button>
                <button onClick={() => act(() => setFocus(item.id, !item.focused_on))}>{item.focused_on ? 'Unfocus' : 'Focus today'}</button>
                <button onClick={() => undoable(`Moved to Someday: ${item.title}`, () => setStatus(item.id, 'someday'))}>Someday</button>
              </div>
              <button className="sheet-letgo" onClick={() => undoable(`Let go: ${item.title}`, () => setStatus(item.id, 'let_go'))}>
                Let it go. That's fine.
              </button>
            </>
          )
        )}

        <div className="sheet-foot">
          <button className="link-danger" onClick={() => undoable(`Deleted: ${item.title}`, () => softDelete('items', item.id))}>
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
