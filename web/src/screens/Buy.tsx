import { useState } from 'react';
import { useQuery } from '@powersync/react';
import { buyQueries } from '../data/queries';
import { ItemRow, type Row } from '../ui/ItemRow';
import { ItemSheet } from '../ui/ItemSheet';
import { quickAddBuy } from '../data/actions';
import { formatNaira } from '../core/parse';
import { haptic } from '../ui/feedback';
import { lineTotal } from '../core/buy';

export function Buy() {
  const q = buyQueries();
  const open = useQuery<Row>(q.open.sql, q.open.params).data;
  const inCart = useQuery<Row>(q.inCart.sql, q.inCart.params).data;
  const frequent = useQuery<{ title: string; n: number }>(q.frequent.sql, q.frequent.params).data;
  const [editing, setEditing] = useState<Row | null>(null);

  const sum = (rows: Row[]) => rows.reduce((s, r) => s + lineTotal(r.price_minor, r.quantity, r.price_basis), 0);
  const listTotal = sum(open);
  const cartTotal = sum(inCart);

  return (
    <div className="screen buy">
      <header className="day-head">
        <h1>Buy</h1>
        <p className="sub">
          {open.length === 0 ? 'Nothing to buy. Nice.' : `${open.length} to get`}
          {listTotal > 0 && ` · about ${formatNaira(listTotal)}`}
          {cartTotal > 0 && ` · ${formatNaira(cartTotal)} in cart`}
        </p>
      </header>

      {frequent.length > 0 && (
        <div className="frequent" aria-label="Frequent items">
          {frequent.map((f) => (
            <button
              key={f.title}
              className="chip"
              onClick={() => {
                haptic();
                quickAddBuy(f.title);
              }}
            >
              + {f.title}
            </button>
          ))}
        </div>
      )}

      <ul className="list list-big">
        {open.map((i) => (
          <ItemRow key={i.id} item={i} onOpen={setEditing} showFocus={false} />
        ))}
      </ul>

      {inCart.length > 0 && (
        <section className="done-today">
          <h2>In the cart today</h2>
          <ul className="list list-big">
            {inCart.map((i) => (
              <ItemRow key={i.id} item={i} onOpen={setEditing} showFocus={false} />
            ))}
          </ul>
        </section>
      )}

      {editing && <ItemSheet item={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
