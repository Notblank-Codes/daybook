import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@powersync/react';
import type { Row } from './ItemRow';
import { setStatus, softDelete, setFocus, setDone, updateBuy, updateItem, activePlansSql, markDay, seriesDoneSql, type ItemFields } from '../data/actions';
import { withUndo } from '../data/undo';
import { buyQueries } from '../data/queries';
import { addDays, atTime, daysBetween, friendlyDate, fromLocalDate, timeOf, toLocalDate, today } from '../core/dates';
import { joinQuantity, lineTotal, readNaira, splitQuantity, type PriceBasis } from '../core/buy';
import { defaultRepeat, describeRule, doneMarker, formatRule, gridDays, isScheduled, parseRule, periodProgress, type Repeat } from '../core/recur';
import { formatNaira } from '../core/parse';
import { Segmented } from '../ds/components';
import { Icon, type IconName } from '../ds/icons';

const REMINDERS: { value: number; label: string }[] = [
  { value: 0, label: 'At the time' },
  { value: 10, label: '10 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
  { value: -1, label: 'No reminder' },
];
type RepeatChoice = 'never' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'days';
type EndChoice = 'never' | 'week' | 'twoweeks' | 'month' | 'threemonths' | 'date';
/** Set periods: "daily for a month" = 30 days including the first. */
const PERIODS: { value: EndChoice; label: string; days: number }[] = [
  { value: 'week', label: 'After 1 week', days: 7 },
  { value: 'twoweeks', label: 'After 2 weeks', days: 14 },
  { value: 'month', label: 'After 1 month', days: 30 },
  { value: 'threemonths', label: 'After 3 months', days: 90 },
];
function endChoice(r: Repeat | null): EndChoice {
  if (!r?.until) return 'never';
  if (r.start) {
    const n = daysBetween(r.start, r.until) + 1;
    const p = PERIODS.find((x) => x.days === n);
    if (p) return p.value;
  }
  return 'date';
}

function repeatChoice(r: Repeat | null): RepeatChoice {
  if (!r) return 'never';
  if (r.freq === 'daily') return r.every === 1 ? 'daily' : 'days';
  return r.freq;
}

/** Full editor for one item: name, notes, date, time, reminder, repeat, type and plan, plus quick moves. All undoable. */
export function ItemSheet({ item, onClose }: { item: Row; onClose: () => void }) {
  const t = today();
  const done = item.status === 'done';
  const isBuy = item.type === 'buy';
  const plans = useQuery<{ id: string; title: string }>(activePlansSql).data;
  const groups = useQuery<{ g: string }>(buyQueries(today()).groups.sql).data;

  const [title, setTitle] = useState(item.title ?? '');
  const [notes, setNotes] = useState(item.notes ?? '');
  const [date, setDate] = useState(item.due_on ?? '');
  const [time, setTime] = useState(timeOf(item.remind_at));
  const [before, setBefore] = useState<number>(item.remind_before ?? 0);
  const [repeat, setRepeat] = useState<Repeat | null>(parseRule(item.recurrence_rule));
  const savedRule = parseRule(item.recurrence_rule);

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
  const notesRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && saveAndClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  useEffect(() => {
    // Keyboard users (Mac) land in the sheet; on phones we don't pop the keyboard uninvited.
    if (matchMedia('(pointer: fine)').matches) sheet.current?.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const n = notesRef.current;
    if (n) {
      n.style.height = 'auto';
      n.style.height = n.scrollHeight + 'px';
    }
  }, [notes]);

  /** The editor's fields that differ from the stored row. `dateOverride` is used by the quick buttons. */
  function changes(dateOverride?: string | null): ItemFields {
    const f: ItemFields = {};
    const name = title.trim() || item.title || '';
    if (name !== item.title) f.title = name;
    const n = notes.trim() || null;
    if (n !== (item.notes || null)) f.notes = n;
    if (isBuy || done) return f;
    const d = dateOverride !== undefined ? dateOverride : date || null;
    // A time needs a day; a time without one means today.
    const day = d ?? (time ? t : null);
    if (day !== (item.due_on ?? null)) f.due_on = day;
    const remind = day ? atTime(day, time) : null;
    if (remind !== (item.remind_at ?? null)) f.remind_at = remind;
    const b = remind ? before : null;
    if ((b === 0 ? null : b) !== (item.remind_before ?? null)) f.remind_before = b === 0 ? null : b;
    const rule = formatRule(repeat);
    if (rule !== (item.recurrence_rule ?? null)) f.recurrence_rule = rule;
    return f;
  }

  async function saveFields(dateOverride?: string | null) {
    if (isBuy) {
      const name = title.trim() || item.title || '';
      const pm = priceMinor === undefined ? item.price_minor : priceMinor;
      const quantity = qtyNum != null && !isNaN(qtyNum) ? String(qtyNum) : null;
      const changed =
        name !== item.title || quantity !== (q0.qty != null ? String(q0.qty) : null) || (unit.trim() || null) !== (q0.unit || null) ||
        pm !== item.price_minor || basis !== (item.price_basis === 'unit' ? 'unit' : 'total') || (group.trim() || null) !== (item.list_group || null);
      if (changed)
        await updateBuy(item.id, { title: name, quantity, unit: unit.trim() || null, priceMinor: pm ?? null, priceBasis: basis, group: group.trim() || null });
      const n = notes.trim() || null;
      const rule = formatRule(repeat);
      const extra: ItemFields = {};
      if (n !== (item.notes || null)) extra.notes = n;
      if (rule !== (item.recurrence_rule ?? null)) extra.recurrence_rule = rule;
      if (Object.keys(extra).length) await updateItem(item.id, extra);
      return;
    }
    const f = changes(dateOverride);
    if (Object.keys(f).length) await updateItem(item.id, f);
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
  /** Quick date buttons keep the chosen time and repeat, and close the sheet. */
  const quickDate = async (d: string | null) => {
    await withUndo('items', item.id, d ? `Moved to ${friendlyDate(d)}: ${item.title}` : `No date: ${item.title}`, async () => {
      await saveFields(d);
      if (item.status !== 'open') await setStatus(item.id, 'open');
    });
    onClose();
  };
  /** Type and plan changes move the item to another list, so they apply at once with undo. */
  const move = (msg: string, f: ItemFields) => undoable(msg, () => updateItem(item.id, f));

  const choice = repeatChoice(repeat);
  const anchor = date || t;
  // Changing how often keeps the set period and series; turning repeat off drops both.
  const keep = (r: Repeat): Repeat =>
    repeat ? { ...r, ...(repeat.start && { start: repeat.start }), ...(repeat.until && { until: repeat.until }), ...(repeat.series && { series: repeat.series }) } : r;
  const setChoice = (c: RepeatChoice) => {
    if (c === 'never') setRepeat(null);
    else if (c === 'days') setRepeat(keep({ freq: 'daily', every: repeat?.freq === 'daily' && repeat.every > 1 ? repeat.every : 2 }));
    else setRepeat(keep(defaultRepeat(c, anchor)));
  };
  // Remember "On a date" even when the picked date happens to match one of the set periods.
  const [endsPick, setEndsPick] = useState<EndChoice | null>(null);
  const ends = repeat?.until ? endsPick ?? endChoice(repeat) : 'never';
  const setEnds = (c: EndChoice) => {
    if (!repeat) return;
    setEndsPick(c);
    const { start: _s, until: _u, ...rest } = repeat;
    if (c === 'never') return setRepeat(rest as Repeat);
    const start = repeat.start && repeat.start <= anchor ? repeat.start : anchor;
    const p = PERIODS.find((x) => x.value === c);
    const until = p ? addDays(start, p.days - 1) : repeat.until && repeat.until >= anchor ? repeat.until : addDays(anchor, 29);
    setRepeat({ ...rest, start, until } as Repeat);
  };
  const plan = plans.find((p) => p.id === item.plan_id);
  const repeatRow = (
    <FieldRow icon="repeat" label="Repeat" note={repeat ? (isBuy ? `Back on the list ${describeRule(repeat, anchor).toLowerCase()} after you buy it` : describeRule(repeat, anchor) + (date ? '' : ', starting today')) : undefined}>
      <select value={choice} onChange={(e) => setChoice(e.target.value as RepeatChoice)} aria-label="Repeat">
        <option value="never">Never</option>
        <option value="daily">Every day</option>
        <option value="weekly">Every week</option>
        <option value="monthly">Every month</option>
        <option value="yearly">Every year</option>
        <option value="days">Every few days</option>
      </select>
      {choice === 'days' && repeat?.freq === 'daily' && (
        <input
          className="sheet-n"
          type="number"
          inputMode="numeric"
          min={2}
          max={365}
          aria-label="Number of days"
          value={repeat.every}
          onChange={(e) => setRepeat(keep({ freq: 'daily', every: Math.min(365, Math.max(1, Number(e.target.value) || 1)) }))}
        />
      )}
    </FieldRow>
  );
  const endsRow = repeat && !isBuy && (
    <FieldRow icon="plans" label="Ends" note={periodProgress(repeat, t) ?? (repeat.until ? `Last day ${friendlyDate(repeat.until)}` : 'Keeps going until you stop it')}>
      <select value={ends} onChange={(e) => setEnds(e.target.value as EndChoice)} aria-label="Ends">
        <option value="never">Never</option>
        {PERIODS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
        <option value="date">On a date</option>
      </select>
      {ends === 'date' && repeat.until && (
        <input
          type="date"
          aria-label="Last day"
          value={repeat.until}
          min={anchor}
          onChange={(e) => e.target.value && setRepeat({ ...repeat, until: e.target.value })}
        />
      )}
    </FieldRow>
  );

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
        <textarea
          ref={notesRef}
          className="sheet-notes"
          aria-label="Notes"
          placeholder="Add notes"
          rows={1}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {done && (
          <button className="sheet-wide" onClick={() => act(() => setDone(item.id, false))}>
            Mark not done
          </button>
        )}

        {isBuy && (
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
              <input value={group} onChange={(e) => setGroup(e.target.value)} placeholder="e.g. Market, Shoprite, Pharmacy" list="buy-groups" />
              <datalist id="buy-groups">
                {groups.map((g) => (
                  <option key={g.g} value={g.g} />
                ))}
              </datalist>
            </label>
          </div>
        )}
        {isBuy && !done && <div className="sheet-rows">{repeatRow}</div>}

        {!isBuy && !done && (
          <>
            <div className="sheet-grid">
              <button onClick={() => quickDate(t)}>Today</button>
              <button onClick={() => quickDate(addDays(t, 1))}>Tomorrow</button>
              <button onClick={() => quickDate(addDays(t, 7))}>Next week</button>
              <button onClick={() => quickDate(null)}>No date</button>
              <button onClick={() => act(() => setFocus(item.id, !item.focused_on))}>{item.focused_on ? 'Unfocus' : 'Focus today'}</button>
              <button onClick={() => undoable(`Moved to Someday: ${item.title}`, () => setStatus(item.id, 'someday'))}>Someday</button>
            </div>

            <div className="sheet-rows">
              <FieldRow icon="calendar" label="Date">
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                {date && <ClearBtn label="Clear date" onClick={() => (setDate(''), setTime(''), setRepeat(null))} />}
              </FieldRow>
              <FieldRow icon="clock" label="Time">
                <input type="time" value={time} onChange={(e) => (setTime(e.target.value), !date && e.target.value && setDate(t))} />
                {time && <ClearBtn label="Clear time" onClick={() => setTime('')} />}
              </FieldRow>
              <FieldRow icon="bell" label="Reminder" note={time ? (before >= 0 ? 'Alerts arrive in a later update' : undefined) : 'Set a time to get a reminder'}>
                <select value={time ? before : ''} disabled={!time} onChange={(e) => setBefore(Number(e.target.value))} aria-label="Reminder">
                  {!time && <option value="">None</option>}
                  {REMINDERS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </FieldRow>
              {repeatRow}
              {endsRow}
            </div>
            {savedRule && (
              <CheckOffs
                item={item}
                rule={savedRule}
                onMoved={(d) => (d ? setDate(d) : onClose())}
              />
            )}
          </>
        )}

        {!done && (
          <div className="sheet-rows">
            <FieldRow icon="tag" label="Type">
              <Segmented
                label="Type"
                value={isBuy ? 'buy' : 'do'}
                onChange={(v) =>
                  v === (isBuy ? 'buy' : 'do')
                    ? undefined
                    : v === 'buy'
                    ? move(`Moved to Buy: ${item.title}`, { type: 'buy', plan_id: null, recurrence_rule: null })
                    : move(`Moved to Today: ${item.title}`, { type: 'do' })
                }
                options={[
                  { value: 'do', label: 'To do' },
                  { value: 'buy', label: 'To buy' },
                ]}
              />
            </FieldRow>
            {!isBuy && (
              <FieldRow icon="plans" label="Plan">
                <select
                  aria-label="Plan"
                  value={item.plan_id ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    const p = plans.find((x) => x.id === id);
                    move(p ? `Added to ${p.title}: ${item.title}` : `Removed from ${plan?.title ?? 'plan'}: ${item.title}`, {
                      plan_id: id,
                      type: id ? 'plan_step' : 'do',
                    });
                  }}
                >
                  <option value="">Not in a plan</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </FieldRow>
            )}
          </div>
        )}

        {!isBuy && !done && (
          <button className="sheet-letgo" onClick={() => undoable(`Let go: ${item.title}`, () => setStatus(item.id, 'let_go'))}>
            Let it go. That's fine.
          </button>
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

function FieldRow({ icon, label, note, children }: { icon: IconName; label: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="frow">
      <Icon name={icon} size={20} />
      <span className="frow-label">{label}</span>
      <div className="frow-ctl">{children}</div>
      {note && <span className="frow-note">{note}</span>}
    </div>
  );
}

function ClearBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="frow-clear" aria-label={label} onClick={onClick}>
      <Icon name="close" size={16} />
    </button>
  );
}

/**
 * The check-off grid of a repeating to-do: one box per day of its set period (or the last four
 * weeks), ticked on the days it was done. Tap a past day or today to tick it or untick it.
 */
function CheckOffs({ item, rule, onMoved }: { item: Row; rule: Repeat; onMoved: (dueOn: string | null) => void }) {
  const t = today();
  const series = rule.series ?? item.id;
  const rows = useQuery<{ id: string; completed_at: string }>(seriesDoneSql, [item.type ?? 'do', doneMarker(series), item.title ?? '']).data;
  const byDay = new Map<string, string>();
  for (const r of rows) if (r.completed_at) byDay.set(toLocalDate(new Date(r.completed_at)), r.id);
  const days = gridDays(rule, t);
  const anchor = item.due_on ?? rule.start ?? t;
  const doneIn = days.filter((d) => byDay.has(d)).length;
  const due = days.filter((d) => d <= t && isScheduled(rule, anchor, d)).length;
  const lead = days.length ? fromLocalDate(days[0]).getDay() : 0; // Sunday-first columns

  async function toggle(day: string) {
    const rowId = byDay.get(day);
    if (rowId) {
      await softDelete('items', rowId);
      return;
    }
    const r = await markDay(item.id, day);
    if (r.finished) onMoved(null);
    else if (r.dueOn !== item.due_on) onMoved(r.dueOn);
  }

  return (
    <section className="checkoffs" aria-label="Check-offs">
      <h3>
        Check-offs <span>{rule.until || rule.start ? `${doneIn} of ${due} days so far` : `${doneIn} in the last 4 weeks`}</span>
      </h3>
      <div className="checkoff-grid" role="group">
        {'SMTWTFS'.split('').map((d, i) => (
          <span key={i} className="co-head" aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={'p' + i} aria-hidden="true" />
        ))}
        {days.map((d) => {
          const on = byDay.has(d);
          const future = d > t;
          const planned = isScheduled(rule, anchor, d);
          const label = `${friendlyDate(d)}: ${on ? 'done' : future ? 'not yet' : 'not done'}`;
          return (
            <button
              key={d}
              className={'co' + (on ? ' co-on' : '') + (planned ? ' co-planned' : '') + (d === t ? ' co-today' : '')}
              disabled={future}
              aria-pressed={on}
              aria-label={label}
              title={label}
              onClick={() => toggle(d)}
            >
              {on ? <Icon name="check" size={14} /> : fromLocalDate(d).getDate()}
            </button>
          );
        })}
      </div>
    </section>
  );
}
