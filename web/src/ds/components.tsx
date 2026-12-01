// Daybook design system components (v2). Presentational: no data access, so they render the same
// in the app and on /styleguide. All colours, sizes and timings come from tokens.css.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';

export type Kind = 'do' | 'buy' | 'plan' | 'journal';
export const KIND_LABEL: Record<Kind, string> = { do: 'Do', buy: 'Buy', plan: 'Plan', journal: 'Journal' };

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Button({
  variant = 'primary',
  icon,
  children,
  ...rest
}: { variant?: 'primary' | 'quiet' | 'ghost' | 'danger'; icon?: IconName } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={cx('ds-btn', `ds-btn-${variant}`, rest.className)}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, ...rest }: { icon: IconName; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={cx('ds-icon-btn', rest.className)} aria-label={label} title={label}>
      <Icon name={icon} />
    </button>
  );
}

export function TypeDot({ kind }: { kind: Kind }) {
  return <span className={`ds-dot ds-k-${kind}`} aria-hidden="true" />;
}

export function Chip({
  selected,
  kind,
  children,
  ...rest
}: { selected?: boolean; kind?: Kind } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={cx('ds-chip', selected && 'ds-chip-on', kind && `ds-k-${kind}`, rest.className)} aria-pressed={selected}>
      {kind && <TypeDot kind={kind} />}
      {children}
    </button>
  );
}

/** Round checkbox. Fills, then draws the tick. */
export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange?: () => void; label: string }) {
  return (
    <button className={cx('ds-check', checked && 'ds-check-on')} role="checkbox" aria-checked={checked} aria-label={label} onClick={onChange}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M7 12.5l3.2 3.2L17 9" />
      </svg>
    </button>
  );
}

export function Star({ on, onChange }: { on: boolean; onChange?: () => void }) {
  return (
    <button className={cx('ds-star', on && 'ds-star-on')} aria-pressed={on} aria-label={on ? 'Remove from focus' : 'Add to focus'} onClick={onChange}>
      <Icon name="star" size={22} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

export function ItemRowView({
  title,
  meta,
  kind,
  showKind,
  done,
  focused,
  showStar = true,
  checkable = true,
  big,
  onToggle,
  onOpen,
  onStar,
}: {
  title: string;
  meta?: ReactNode;
  kind?: Kind;
  showKind?: boolean;
  done?: boolean;
  focused?: boolean;
  showStar?: boolean;
  checkable?: boolean;
  big?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  onStar?: () => void;
}) {
  return (
    <li className={cx('ds-row', done && 'ds-row-done', big && 'ds-row-big')}>
      {checkable ? (
        <Checkbox checked={!!done} onChange={onToggle} label={done ? `Mark ${title} not done` : `Mark ${title} done`} />
      ) : (
        <span className="ds-row-lead" aria-hidden="true" />
      )}
      <button className="ds-row-body" onClick={onOpen} aria-label={`Open ${title}`}>
        <span className="ds-row-title">{title}</span>
        {(meta || (showKind && kind)) && (
          <span className="ds-row-meta">
            {showKind && kind && (
              <>
                <TypeDot kind={kind} />
                {KIND_LABEL[kind]}
                {meta && ' · '}
              </>
            )}
            {meta}
          </span>
        )}
      </button>
      {showStar && !done && <Star on={!!focused} onChange={onStar} />}
    </li>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="ds-list">{children}</ul>;
}

export function SectionHeader({
  title,
  count,
  open,
  onToggle,
}: {
  title: string;
  count?: number;
  open?: boolean;
  onToggle?: () => void;
}) {
  const label = (
    <>
      <span>{title}</span>
      {count != null && <span className="ds-count">{count}</span>}
    </>
  );
  if (!onToggle) return <h2 className="ds-section">{label}</h2>;
  return (
    <h2 className="ds-section">
      <button className="ds-section-toggle" aria-expanded={open} onClick={onToggle}>
        {label}
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={18} />
      </button>
    </h2>
  );
}

export function TextField({
  label,
  type = 'text',
  hint,
  ...rest
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPw = type === 'password';
  return (
    <div className="ds-field">
      <label htmlFor={id}>{label}</label>
      <div className="ds-field-box">
        <input id={id} type={isPw && shown ? 'text' : type} {...rest} />
        {isPw && (
          <IconButton icon={shown ? 'eyeOff' : 'eye'} label={shown ? 'Hide password' : 'Show password'} type="button" onClick={() => setShown(!shown)} />
        )}
      </div>
      {hint && <p className="ds-field-hint">{hint}</p>}
    </div>
  );
}

export function CaptureBar({ placeholder, value, onChange }: { placeholder: string; value?: string; onChange?: (v: string) => void }) {
  return (
    <div className="ds-capture">
      <Icon name="plus" className="ds-capture-icon" />
      <input aria-label="Capture" placeholder={placeholder} value={value} onChange={(e) => onChange?.(e.target.value)} enterKeyHint="done" />
      {value && (
        <button className="ds-capture-go" aria-label="Save">
          <Icon name="enter" size={18} />
        </button>
      )}
    </div>
  );
}

export type SyncState = { kind: 'off' } | { kind: 'synced' } | { kind: 'syncing' } | { kind: 'offline'; pending: number } | { kind: 'error'; detail: string };

export function syncLabel(s: SyncState): { short: string; long: string; icon: IconName } {
  switch (s.kind) {
    case 'off':
      return { short: 'Sync off', long: 'Sync is off. Tap to sign in', icon: 'cloudOff' };
    case 'synced':
      return { short: 'Synced', long: 'Synced. Everything is backed up', icon: 'cloud' };
    case 'syncing':
      return { short: 'Syncing', long: 'Syncing your changes', icon: 'sync' };
    case 'offline':
      return {
        short: s.pending ? `Offline · ${s.pending}` : 'Offline',
        long: `Offline. ${s.pending} ${s.pending === 1 ? 'change' : 'changes'} saved here, will sync later`,
        icon: 'cloudOff',
      };
    case 'error':
      return { short: 'Sync issue', long: `Sync problem: ${s.detail}. Tap for details`, icon: 'alert' };
  }
}

export function SyncStatus({ state, onClick, compact }: { state: SyncState; onClick?: () => void; compact?: boolean }) {
  const l = syncLabel(state);
  const quiet = state.kind === 'synced' || state.kind === 'syncing';
  return (
    <button className={cx('ds-sync', `ds-sync-${state.kind}`, compact && 'ds-sync-compact')} onClick={onClick} aria-label={l.long} title={l.long}>
      <Icon name={l.icon} size={18} className={state.kind === 'syncing' ? 'ds-spin' : undefined} />
      {/* In the header, the calm states are icon-only; anything that needs attention also says so in words. */}
      {(!compact || !quiet) && <span>{l.short}</span>}
    </button>
  );
}

/** Undo toast. Sits above the tab bar and never pushes content. The bar shows the 5 s window. */
export function Toast({ message, action, onAction, seconds = 5, static: isStatic }: { message: string; action?: string; onAction?: () => void; seconds?: number; static?: boolean }) {
  return (
    <div className={cx('ds-toast', isStatic && 'ds-toast-static')} role="status">
      <span className="ds-toast-msg">{message}</span>
      {action && (
        <button className="ds-toast-action" onClick={onAction}>
          <Icon name="undo" size={18} />
          {action}
        </button>
      )}
      <span className="ds-toast-timer" style={{ animationDuration: `${seconds}s` }} aria-hidden="true" />
    </div>
  );
}

export function ProgressRing({ done, total, size = 44 }: { done: number; total: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const f = total ? done / total : 0;
  return (
    <svg className="ds-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${done} of ${total} focus done`}>
      <circle cx={size / 2} cy={size / 2} r={r} className="ds-ring-track" />
      <circle cx={size / 2} cy={size / 2} r={r} className="ds-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle">
        {done}/{total}
      </text>
    </svg>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="ds-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label={label}>
      <span style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%` }} />
    </div>
  );
}

export const MOODS = ['😞', '😕', '😐', '🙂', '😄'];
export const MOOD_NAMES = ['Rough', 'Meh', 'Okay', 'Good', 'Great'];
export function MoodPicker({ value, onChange }: { value: number | null; onChange?: (v: number | null) => void }) {
  return (
    <div className="ds-moods" role="radiogroup" aria-label="Mood">
      {MOODS.map((m, i) => (
        <button key={m} role="radio" aria-checked={value === i + 1} aria-label={MOOD_NAMES[i]} className={cx('ds-mood', value === i + 1 && 'ds-mood-on')} onClick={() => onChange?.(value === i + 1 ? null : i + 1)}>
          <span aria-hidden="true">{m}</span>
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="ds-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} className={cx(value === o.value && 'ds-seg-on')} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ds-empty">
      <p className="ds-empty-title">{title}</p>
      {children && <div className="ds-empty-body">{children}</div>}
    </div>
  );
}

export function Money({ kobo }: { kobo: number }) {
  const n = kobo / 100;
  return <span className="ds-money">₦{n.toLocaleString('en-NG', { maximumFractionDigits: n % 1 ? 2 : 0 })}</span>;
}

export function PlanCard({ title, date, done, total, next, onOpen }: { title: string; date?: string; done: number; total: number; next?: string; onOpen?: () => void }) {
  return (
    <button className="ds-plan" onClick={onOpen}>
      <span className="ds-plan-title">{title}</span>
      <span className="ds-row-meta">
        {[date, total ? `${done} of ${total} steps` : 'No steps yet'].filter(Boolean).join(' · ')}
      </span>
      {total > 0 && <ProgressBar value={done / total} label={`${title} progress`} />}
      {next && (
        <span className="ds-plan-next">
          <Icon name="arrowRight" size={16} /> Next: {next}
        </span>
      )}
    </button>
  );
}

export function Sheet({ title, children, onClose, inline }: { title: string; children: ReactNode; onClose?: () => void; inline?: boolean }) {
  useEffect(() => {
    if (inline || !onClose) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [inline, onClose]);
  const body = (
    <div className={cx('ds-sheet', inline && 'ds-sheet-inline')} role="dialog" aria-modal={!inline} aria-label={title}>
      <div className="ds-sheet-grab" aria-hidden="true" />
      {children}
    </div>
  );
  if (inline) return body;
  return (
    <div className="ds-scrim" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>{body}</div>
    </div>
  );
}

export function NavItem({ icon, label, active, kind, onClick, badge }: { icon: IconName; label: string; active?: boolean; kind?: Kind; onClick?: () => void; badge?: number }) {
  return (
    <button className={cx('ds-nav', active && 'ds-nav-on', kind && `ds-k-${kind}`)} aria-current={active ? 'page' : undefined} onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
      {badge ? <span className="ds-nav-badge">{badge}</span> : null}
    </button>
  );
}
