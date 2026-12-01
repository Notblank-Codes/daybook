import { useState } from 'react';
import type { ItemRow as Item } from '../data/schema';
import { completeItem, setDone, setFocus, softDelete } from '../data/actions';
import { withUndo } from '../data/undo';
import { lineTotal } from '../core/buy';
import { friendlyDate, friendlyTime } from '../core/dates';
import { describeRule, parseRule } from '../core/recur';
import { formatNaira } from '../core/parse';
import { haptic } from './feedback';
import { Icon } from '../ds/icons';

export type Row = Item & { id: string; plan_title?: string | null };

export function ItemRow({
  item,
  onOpen,
  showFocus = true,
  showDate = true,
}: {
  item: Row;
  onOpen?: (item: Row) => void;
  showFocus?: boolean;
  showDate?: boolean;
}) {
  const [popping, setPopping] = useState(false);
  const done = item.status === 'done';
  const focused = !!item.focused_on;

  async function toggle() {
    if (popping) return;
    if (!done) {
      setPopping(true);
      haptic('done');
      // Let the check animation play before the row moves to "Done today".
      setTimeout(
        () =>
          withUndo(
            'items',
            item.id,
            (next) => (next ? `Done. Next one: ${friendlyDate(next.dueOn)}` : `Done: ${item.title}`),
            () => completeItem(item.id),
            async (next) => void (next && (await softDelete('items', next.id))),
          ),
        950,
      );
    } else {
      await setDone(item.id, false);
    }
  }

  const meta: string[] = [];
  if (showDate && item.due_on) meta.push(friendlyDate(item.due_on) + (item.remind_at ? ' ' + friendlyTime(item.remind_at) : ''));
  const qty = [item.quantity, item.unit].filter(Boolean).join(' ');
  if (qty) meta.push(/^\d+(\.\d+)?$/.test(qty) ? '×' + qty : qty);
  if (item.price_minor != null)
    meta.push(
      item.price_basis === 'unit'
        ? `${formatNaira(item.price_minor)} each · ${formatNaira(lineTotal(item.price_minor, item.quantity, 'unit'))}`
        : formatNaira(item.price_minor),
    );
  if (item.list_group) meta.push(item.list_group);
  if (item.plan_title) meta.push(item.plan_title);
  const rule = parseRule(item.recurrence_rule);
  if (rule) meta.push(describeRule(rule, item.due_on));

  return (
    <li className={'item' + (done ? ' item-done' : '') + (popping ? ' item-pop' : '')}>
      <button className="check" onClick={toggle} aria-label={done ? 'Mark not done' : 'Mark done'}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M7 12.5l3.2 3.2L17 9" />
        </svg>
      </button>
      <button className="item-body" onClick={() => onOpen?.(item)} disabled={!onOpen}>
        <span className="item-title">{item.title}</span>
        {meta.length > 0 && <span className="item-meta">{meta.join(' · ')}</span>}
      </button>
      {showFocus && !done && (
        <button
          className={'star' + (focused ? ' star-on' : '')}
          onClick={() => {
            haptic();
            setFocus(item.id, !focused);
          }}
          aria-label={focused ? 'Remove from focus' : 'Add to focus'}
        >
          <Icon name="star" size={22} fill={focused ? 'currentColor' : 'none'} />
        </button>
      )}
    </li>
  );
}
