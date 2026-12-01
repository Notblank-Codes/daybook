import { useQuery } from '@powersync/react';
import { today } from '../core/dates';
import { lineTotal } from '../core/buy';
import { formatNaira } from '../core/parse';
import { MOODS } from '../ds/components';
import { Icon } from '../ds/icons';

/** Right-hand panel on Today when the window is wide (Mac, tablet landscape). */
export function TodayAside({ goBuy, goJournal, goPlans }: { goBuy: () => void; goJournal: () => void; goPlans: () => void }) {
  const t = today();
  const buy = useQuery<{ price_minor: number | null; quantity: string | null; price_basis: string | null }>(
    `SELECT price_minor, quantity, price_basis FROM items WHERE deleted_at IS NULL AND type = 'buy' AND status = 'open' AND (due_on IS NULL OR due_on <= ?)`,
    [t],
  ).data;
  const entry = useQuery<{ text: string; mood: number | null }>(
    `SELECT text, mood FROM journal_entries WHERE deleted_at IS NULL AND entry_date = ? ORDER BY created_at DESC LIMIT 1`,
    [t],
  ).data[0];
  const next = useQuery<{ plan: string; step: string }>(
    `SELECT p.title AS plan, i.title AS step FROM plans p JOIN items i ON i.id = p.next_step_item_id
     WHERE p.deleted_at IS NULL AND p.archived_at IS NULL AND i.deleted_at IS NULL AND i.status = 'open'
     ORDER BY COALESCE(p.target_date, '9999') LIMIT 1`,
  ).data[0];
  const total = buy.reduce((s, r) => s + lineTotal(r.price_minor, r.quantity, r.price_basis), 0);

  return (
    <aside className="today-aside" aria-label="At a glance">
      <button className="glance ds-k-buy" onClick={goBuy}>
        <span className="glance-label">
          <Icon name="buy" size={18} /> Buy list
        </span>
        <span className="glance-value">{buy.length ? `${buy.length} to get` : 'Nothing to buy'}</span>
        {total > 0 && <span className="glance-sub money">about {formatNaira(total)}</span>}
      </button>
      <button className="glance ds-k-journal" onClick={goJournal}>
        <span className="glance-label">
          <Icon name="journal" size={18} /> Today's line
        </span>
        {entry ? (
          <span className="glance-quote">
            {entry.mood ? MOODS[entry.mood - 1] + ' ' : ''}
            {entry.text}
          </span>
        ) : (
          <span className="glance-sub">Nothing written yet. One line is enough.</span>
        )}
      </button>
      <button className="glance ds-k-plan" onClick={goPlans}>
        <span className="glance-label">
          <Icon name="plans" size={18} /> Next plan step
        </span>
        {next ? (
          <>
            <span className="glance-value">{next.step}</span>
            <span className="glance-sub">{next.plan}</span>
          </>
        ) : (
          <span className="glance-sub">Pick a next step in any plan and it shows here.</span>
        )}
      </button>
    </aside>
  );
}
