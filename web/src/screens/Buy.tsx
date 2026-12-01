import { useState } from 'react';
import { useQuery } from '@powersync/react';
import { buyQueries } from '../data/queries';
import { ItemRow, type Row } from '../ui/ItemRow';
import { ItemSheet } from '../ui/ItemSheet';
import { quickAddBuy } from '../data/actions';
import { offerUndo } from '../data/undo';
import { formatNaira } from '../core/parse';
import { friendlyDate, today } from '../core/dates';
import { haptic } from '../ui/feedback';
import { usePersistent } from '../ui/usePersistent';
import { groupRows, storeTotals } from '../core/buy';
import { Icon } from '../ds/icons';

export function Buy() {
  const t = today();
  // "Clear checked" hides today's cart on this device; the items stay in history (prices, frequent).
  const [clearedAt, setClearedAt] = usePersistent<string | null>('buy.clearedAt', null);
  const [store, setStore] = usePersistent('buy.storeMode', false);
  const q = buyQueries(t, clearedAt);
  const open = useQuery<Row>(q.open.sql, q.open.params).data;
  const inCart = useQuery<Row>(q.inCart.sql, q.inCart.params).data;
  const comingBack = useQuery<Row>(q.comingBack.sql, q.comingBack.params).data;
  const frequent = useQuery<{ title: string; n: number }>(q.frequent.sql, q.frequent.params).data;
  const [editing, setEditing] = useState<Row | null>(null);
  const [backOpen, setBackOpen] = usePersistent('fold.buyBack', false);

  const totals = storeTotals(open, inCart);
  const groups = groupRows(open);
  const grouped = groups.length > 1 || (groups.length === 1 && groups[0].group !== 'Other');

  const clearChecked = () => {
    const before = clearedAt;
    setClearedAt(new Date().toISOString());
    haptic();
    offerUndo(`Cleared ${inCart.length} from the cart`, async () => setClearedAt(before));
  };

  const row = (i: Row) => <ItemRow key={i.id} item={i} onOpen={setEditing} showFocus={false} />;

  return (
    <div className={'screen buy' + (store ? ' buy-store' : '')}>
      <header className="day-head buy-head">
        <div>
          <h1>Buy</h1>
          <p className="sub">
            {open.length === 0 ? 'Nothing to buy. Nice.' : `${open.length} to get`}
            {!store && totals.left > 0 && ` · about ${formatNaira(totals.left)}`}
          </p>
        </div>
        <button className={'store-toggle' + (store ? ' store-on' : '')} aria-pressed={store} onClick={() => setStore(!store)}>
          <Icon name="store" size={20} />
          {store ? 'Shopping' : 'Go shopping'}
        </button>
      </header>

      {!store && frequent.length > 0 && (
        <div className="frequent" aria-label="Buy again">
          {frequent.map((f) => (
            <button
              key={f.title}
              className="chip"
              onClick={() => {
                haptic();
                quickAddBuy(f.title);
              }}
            >
              <Icon name="plus" size={16} /> {f.title}
            </button>
          ))}
        </div>
      )}

      {store && grouped ? (
        groups.map((g) => (
          <section key={g.group} className="buy-group">
            <h2>{g.group}</h2>
            <ul className="list list-big">
              {g.rows.map((i) => (
                <ItemRow key={i.id} item={i} onOpen={setEditing} showFocus={false} showGroup={false} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <ul className="list list-big">{open.map(row)}</ul>
      )}

      {inCart.length > 0 && (
        <section className="done-today">
          <div className="cart-head">
            <h2>In the cart</h2>
            <button className="link-btn" onClick={clearChecked}>
              Clear checked
            </button>
          </div>
          <ul className="list list-big">{inCart.map(row)}</ul>
        </section>
      )}

      {comingBack.length > 0 && (
        <section className="buy-back">
          <button className="fold" aria-expanded={backOpen} onClick={() => setBackOpen(!backOpen)}>
            Coming back ({comingBack.length})
            <Icon name={backOpen ? 'chevronDown' : 'chevronRight'} size={18} />
          </button>
          {backOpen && (
            <ul className="list">
              {comingBack.map((i) => (
                <ItemRow key={i.id} item={{ ...i }} onOpen={setEditing} showFocus={false} showDate />
              ))}
            </ul>
          )}
          {!backOpen && <p className="sub back-note">Repeating items return on {friendlyDate(comingBack[0].due_on!)}{comingBack.length > 1 ? ' and later' : ''}.</p>}
        </section>
      )}

      {store && (
        <div className="store-bar" role="status" aria-live="polite">
          <div>
            <span className="store-label">Spent</span>
            <span className="store-num">{formatNaira(totals.spent)}</span>
          </div>
          <div>
            <span className="store-label">Left</span>
            <span className="store-num">{formatNaira(totals.left)}</span>
          </div>
          <div>
            <span className="store-label">Total</span>
            <span className="store-num">{formatNaira(totals.spent + totals.left)}</span>
          </div>
          {totals.unpriced > 0 && <p className="store-note">{totals.unpriced} without a price</p>}
        </div>
      )}

      {editing && <ItemSheet item={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
