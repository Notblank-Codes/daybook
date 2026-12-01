import { useEffect, useRef, useState } from 'react';
import { detectKind, parseCapture, reparseAs, type ItemKind, type Parsed, formatNaira } from '../core/parse';
import { friendlyDate, friendlyTime } from '../core/dates';
import { saveCapture, discardCapture, type Captured } from '../data/actions';
import { haptic } from './feedback';

export const KIND_LABEL: Record<ItemKind, string> = { do: 'Do', buy: 'Buy', plan: 'Plan', journal: 'Journal' };

const PLACEHOLDER: Record<ItemKind, string> = {
  do: 'Add anything…',
  buy: 'Add to Buy…',
  plan: 'New plan…',
  journal: 'One line about today…',
};

function parseWithDefault(raw: string, fallback: ItemKind): Parsed {
  const { explicit } = detectKind(raw);
  if (!explicit && fallback !== 'do') return reparseAs(raw, fallback);
  return parseCapture(raw);
}

export function describe(p: Parsed): string {
  const bits: string[] = [KIND_LABEL[p.kind]];
  if (p.dueOn) bits.push(friendlyDate(p.dueOn) + (p.remindAt ? ' ' + friendlyTime(p.remindAt) : ''));
  if (p.quantity) bits.push(p.quantity);
  if (p.priceMinor != null) bits.push(formatNaira(p.priceMinor));
  return bits.join(' · ');
}

/** The one input box. Never blocks: Enter saves immediately, then offers a chip to fix the type. */
export function Capture({ defaultKind, autoFocus, initialText }: { defaultKind: ItemKind; autoFocus?: boolean; initialText?: string }) {
  const [text, setText] = useState(initialText ?? '');
  const [last, setLast] = useState<Captured | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (initialText) setText(initialText);
  }, [initialText]);

  const preview = text.trim() ? parseWithDefault(text, defaultKind) : null;

  function showChip(c: Captured) {
    setLast(c);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLast(null), 6000);
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const raw = text.trim();
    if (!raw) return;
    setText('');
    const parsed = parseWithDefault(raw, defaultKind);
    const saved = await saveCapture(parsed, raw);
    haptic('light');
    showChip(saved);
    inputRef.current?.focus();
  }

  async function changeKind(kind: ItemKind) {
    if (!last || last.parsed.kind === kind) return;
    await discardCapture(last);
    const saved = await saveCapture(reparseAs(last.raw, kind), last.raw);
    showChip(saved);
  }

  async function undo() {
    if (!last) return;
    await discardCapture(last);
    setText(last.raw);
    setLast(null);
    inputRef.current?.focus();
  }

  return (
    <div className="capture">
      <form onSubmit={submit} className="capture-form">
        <input
          ref={inputRef}
          className="capture-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={PLACEHOLDER[defaultKind]}
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="on"
          spellCheck
          aria-label="Capture"
        />
        {text.trim() && (
          <button type="submit" className="capture-add" aria-label="Add">
            ↵
          </button>
        )}
      </form>
      {/* Both pop-overs float over the content below, so nothing on the page ever moves. */}
      {preview && (
        <div className="capture-pop capture-preview" aria-live="polite">
          {describe(preview)}
        </div>
      )}
      {!preview && last && (
        <div className="capture-pop chip-row" role="status">
          <span className="chip-saved">✓ Saved as {KIND_LABEL[last.parsed.kind]}. Change it?</span>
          <div className="chip-line">
            {(['do', 'buy', 'plan', 'journal'] as ItemKind[]).map((k) => (
              <button key={k} className={'chip kind-' + k + (k === last.parsed.kind ? ' chip-on' : '')} aria-pressed={k === last.parsed.kind} onClick={() => changeKind(k)}>
                {KIND_LABEL[k]}
              </button>
            ))}
            <button className="chip chip-ghost" onClick={undo}>
              Undo
            </button>
          </div>
          <button className="chip-close" aria-label="Dismiss" onClick={() => setLast(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
