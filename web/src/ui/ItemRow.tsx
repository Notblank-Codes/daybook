import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { ItemRow as Item } from '../data/schema';
import { completeItem, setDone, setFocus, softDelete, updateItem } from '../data/actions';
import { withUndo } from '../data/undo';
import { lineTotal } from '../core/buy';
import { addDays, atTime, friendlyDate, friendlyTime, timeOf, today } from '../core/dates';
import { isSwipe, swipeAction, swipeOffset } from '../core/swipe';
import { describeRule, parseRule, periodProgress } from '../core/recur';
import { formatNaira } from '../core/parse';
import { haptic } from './feedback';
import { Icon } from '../ds/icons';

export type Row = Item & { id: string; plan_title?: string | null };

export function ItemRow({
  item,
  onOpen,
  showFocus = true,
  showDate = true,
  showGroup = true,
}: {
  item: Row;
  onOpen?: (item: Row) => void;
  showFocus?: boolean;
  showDate?: boolean;
  showGroup?: boolean;
}) {
  const [popping, setPopping] = useState(false);
  const done = item.status === 'done';
  const focused = !!item.focused_on;

  // ---- Swipe (touch only): right = done, left = tomorrow (to-dos) or remove (Buy). ----
  const leftAction = done ? null : item.type === 'buy' ? 'Remove' : item.type === 'do' ? 'Tomorrow' : null;
  const [dx, setDx] = useState(0);
  const drag = useRef<{ x: number; y: number; w: number; on: boolean; armed: string | null; id: number } | null>(null);
  const swallowClick = useRef(false);
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || done || popping) return;
    drag.current = { x: e.clientX, y: e.clientY, w: e.currentTarget.getBoundingClientRect().width, on: false, armed: null, id: e.pointerId };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    let mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.on) {
      if (!isSwipe(mx, my)) return;
      d.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (mx < 0 && !leftAction) mx = 0;
    const armed = swipeAction(mx, d.w);
    if (armed !== d.armed) {
      d.armed = armed;
      if (armed) haptic();
    }
    setDx(swipeOffset(mx, d.w));
  };
  const endSwipe = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    swallowClick.current = true;
    setTimeout(() => (swallowClick.current = false), 50);
    setDx(0);
    if (d.armed === 'right') toggle();
    if (d.armed === 'left') laterOrRemove();
  };
  async function laterOrRemove() {
    if (item.type === 'buy') return withUndo('items', item.id, `Removed: ${item.title}`, () => softDelete('items', item.id));
    const tmr = addDays(today(), 1);
    return withUndo('items', item.id, `Moved to tomorrow: ${item.title}`, () =>
      updateItem(item.id, { due_on: tmr, remind_at: item.remind_at ? atTime(tmr, timeOf(item.remind_at)) : null }),
    );
  }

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
  if (item.list_group && showGroup) meta.push(item.list_group);
  if (item.plan_title) meta.push(item.plan_title);
  const rule = parseRule(item.recurrence_rule);
  if (rule) meta.push(periodProgress(rule, item.due_on ?? today()) ?? describeRule(rule, item.due_on));

  return (
    <li
      className={'item' + (done ? ' item-done' : '') + (popping ? ' item-pop' : '')}
      data-id={item.id}
      data-swipe={dx > 0 ? 'right' : dx < 0 ? 'left' : undefined}
      data-swipe-label={dx > 0 ? 'Done' : dx < 0 ? leftAction ?? undefined : undefined}
      style={dx ? ({ '--dx': `${dx}px`, '--sw': `${Math.abs(dx)}px` } as CSSProperties) : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endSwipe}
      onPointerCancel={() => ((drag.current = null), setDx(0))}
      onClickCapture={(e) => swallowClick.current && (e.stopPropagation(), e.preventDefault())}
    >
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
