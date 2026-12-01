// In-app reminders: a banner for reminders whose time has passed, and a system alert at the time
// while Daybook is open (if alerts are allowed). Push for when the app is closed is separate.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@powersync/react';
import { firedReminders, nextReminder, pruneDismissed, fireAt } from '../core/remind';
import { completeItem, softDelete } from '../data/actions';
import { withUndo } from '../data/undo';
import { friendlyDate, friendlyTime, today } from '../core/dates';
import { Icon } from '../ds/icons';
import { usePersistent } from './usePersistent';
import type { Row } from './ItemRow';
import { disablePush, enablePush, pushState, type PushState } from '../data/push';

const SQL = `SELECT * FROM items WHERE deleted_at IS NULL AND status = 'open' AND remind_at IS NOT NULL AND remind_at >= ?`;

export function ReminderBanner({ onOpen }: { onOpen: (r: Row) => void }) {
  const since = useMemo(() => new Date(Date.now() - 3 * 86_400_000).toISOString(), []);
  const items = useQuery<Row>(SQL, [since]).data;
  const [now, setNow] = useState(() => Date.now());
  const [dismissed, setDismissed] = usePersistent<Record<string, number>>('remind.dismissed', {});
  const alerted = useRef(new Set<string>());

  // Re-check every 30 s, and exactly when the next reminder is due.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const next = nextReminder(items, now);
  useEffect(() => {
    if (!next) return;
    const id = setTimeout(() => setNow(Date.now()), Math.min(next.at - Date.now() + 50, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [next?.at, next]);

  const fired = firedReminders(items, now, dismissed);

  // A system alert for anything that fired in the last 2 minutes, once, while the app is open.
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    for (const i of fired) {
      const f = fireAt(i)!;
      if (now - f > 120_000 || alerted.current.has(i.id + f)) continue;
      alerted.current.add(i.id + f);
      navigator.serviceWorker?.ready
        .then((r) => r.showNotification(i.title ?? 'Reminder', { body: when(i), tag: i.id, data: { id: i.id } }))
        .catch(() => new Notification(i.title ?? 'Reminder', { body: when(i), tag: i.id }));
    }
  }, [fired, now]);

  if (!fired.length) return null;
  const first = fired[0];
  const dismiss = (i: Row) => setDismissed({ ...pruneDismissed(dismissed, Date.now()), [i.id]: Date.now() });
  return (
    <div className="remind-banner" role="status" aria-live="polite">
      <Icon name="bell" size={20} />
      <button className="remind-text" onClick={() => onOpen(first)}>
        <span className="remind-title">{first.title}</span>
        <span className="remind-when">
          {when(first)}
          {fired.length > 1 && ` · ${fired.length - 1} more`}
        </span>
      </button>
      <button
        className="remind-btn"
        aria-label={`Mark done: ${first.title}`}
        onClick={() =>
          withUndo(
            'items',
            first.id,
            `Done: ${first.title}`,
            () => completeItem(first.id),
            async (n) => void (n && (await softDelete('items', n.id))),
          )
        }
      >
        <Icon name="check" size={20} />
      </button>
      <button className="remind-btn" aria-label={`Dismiss reminder: ${first.title}`} onClick={() => dismiss(first)}>
        <Icon name="close" size={20} />
      </button>
    </div>
  );
}

function when(i: Row): string {
  const day = i.due_on && i.due_on !== today() ? friendlyDate(i.due_on) + ' ' : '';
  return `${day}${i.remind_at ? friendlyTime(i.remind_at) : ''}`;
}

/** Settings: allow system alerts on this device. */
export function AlertPermission() {
  const supported = typeof Notification !== 'undefined';
  const [perm, setPerm] = useState(supported ? Notification.permission : 'unsupported');
  if (!supported)
    return <p className="sub">This browser can't show alerts. On iPhone, add Daybook to your Home Screen first (Share, Add to Home Screen), then open it from there.</p>;
  if (perm === 'granted') return <PushToggle />;
  if (perm === 'denied') return <p className="sub">Alerts are blocked for Daybook. Turn them on in your browser or phone settings.</p>;
  return (
    <div className="btn-col">
      <button className="btn btn-quiet" onClick={async () => setPerm(await Notification.requestPermission())}>
        <Icon name="bell" size={18} /> Allow alerts on this device
      </button>
    </div>
  );
}

const PUSH_TEXT: Record<PushState, string> = {
  unsupported: "This browser can't get reminders while Daybook is closed. Alerts still show while it's open.",
  'needs-install': 'To get reminders while Daybook is closed, add it to your Home Screen (Share, Add to Home Screen) and open it from there.',
  'signed-out': 'Alerts show while Daybook is open. Sign in under Sync to also get them when Daybook is closed.',
  off: 'Alerts show while Daybook is open.',
  on: 'Reminders arrive on this device even when Daybook is closed.',
  blocked: 'Alerts are blocked for Daybook. Turn them on in your browser or phone settings.',
};

/** Settings: reminders when the app is closed (web push), per device. */
export function PushToggle() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    pushState().then(setState, () => setState('unsupported'));
  }, []);
  if (!state) return null;
  const run = async (f: () => Promise<PushState>) => {
    setBusy(true);
    setErr('');
    try {
      setState(await f());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="btn-col">
      <p className="sub">{PUSH_TEXT[state]}</p>
      {state === 'off' && (
        <button className="btn btn-quiet" disabled={busy} onClick={() => run(enablePush)}>
          <Icon name="bell" size={18} /> {busy ? 'Turning on…' : 'Also remind me when Daybook is closed'}
        </button>
      )}
      {state === 'on' && (
        <button className="btn btn-quiet" disabled={busy} onClick={() => run(disablePush)}>
          Stop reminders when closed
        </button>
      )}
      {err && (
        <p className="sub form-msg" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
