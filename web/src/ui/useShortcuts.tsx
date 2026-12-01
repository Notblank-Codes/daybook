// Keyboard shortcuts for the whole app (see core/keys.ts). Rows are found in the page, so every
// list on every screen works without wiring: J/K select, X/F/E press that row's own buttons.
import { useEffect, useState } from 'react';
import { commandFor, moveIndex, SHORTCUTS } from '../core/keys';
import { runUndo } from '../data/undo';

const SEL = 'item-kbd';

function typingIn(el: Element | null) {
  return !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable);
}
const rows = () => [...document.querySelectorAll<HTMLElement>('main .item')].filter((r) => r.offsetParent !== null);

export function useShortcuts({ goTab, search }: { goTab: (index: number) => void; search?: () => void }) {
  const [help, setHelp] = useState(false);

  useEffect(() => {
    let selected: string | null = null;
    const current = () => rows().findIndex((r) => r.dataset.id === selected);
    const mark = (el: HTMLElement | undefined) => {
      document.querySelectorAll('.' + SEL).forEach((r) => r.classList.remove(SEL));
      selected = el?.dataset.id ?? null;
      if (el) {
        el.classList.add(SEL);
        el.scrollIntoView({ block: 'nearest' });
      }
    };
    // React re-renders drop the class; put it back on the same row id.
    const keep = new MutationObserver(() => {
      if (!selected) return;
      const el = document.querySelector<HTMLElement>(`main .item[data-id="${selected}"]`);
      if (el && !el.classList.contains(SEL)) el.classList.add(SEL);
    });
    keep.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    const clearOnPointer = () => mark(undefined);

    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const sheetOpen = !!document.querySelector('[role="dialog"]');
      const cmd = commandFor(e, typingIn(document.activeElement));
      if (!cmd) return;
      if (sheetOpen && cmd.kind !== 'search') return; // a sheet owns the keyboard (Escape closes it)
      const list = rows();
      const row = list[current()];
      const press = (sel: string) => row?.querySelector<HTMLElement>(sel)?.click();
      switch (cmd.kind) {
        case 'capture':
          document.querySelector<HTMLInputElement>('.capture-input')?.focus();
          break;
        case 'move':
          mark(list[moveIndex(current(), cmd.by, list.length)]);
          break;
        case 'complete': {
          // After it settles, select the row that takes its place.
          const i = current();
          press('.check');
          setTimeout(() => {
            const after = rows();
            const still = after.find((r) => r.dataset.id === selected);
            if (!still || still.classList.contains('item-done')) mark(after[Math.min(i, after.length - 1)]);
          }, 1400);
          break;
        }
        case 'focus':
          press('.star');
          break;
        case 'edit':
          if (!row) return;
          press('.item-body:not(:disabled)');
          break;
        case 'tab':
          mark(undefined);
          goTab(cmd.index);
          break;
        case 'search':
          if (!search) return;
          search();
          break;
        case 'undo':
          runUndo();
          break;
        case 'help':
          setHelp((h) => !h);
          break;
        case 'clear':
          if (!selected) return;
          mark(undefined);
          break;
      }
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', clearOnPointer);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('pointerdown', clearOnPointer);
      keep.disconnect();
    };
  }, [goTab, search]);

  return { help, openHelp: () => setHelp(true), closeHelp: () => setHelp(false) };
}

export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === '?') && (e.preventDefault(), onClose());
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet keys-sheet" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <h2 className="keys-title">Keyboard shortcuts</h2>
        <dl className="keys">
          {SHORTCUTS.map(([k, what]) => (
            <div key={k}>
              <dt>
                {k.split('  ').map((p, i) => (p === 'or' ? <span key={i}> {p} </span> : <kbd key={i}>{p}</kbd>))}
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <p className="keys-note">On a phone, swipe a row right to mark it done, or left to move it to tomorrow.</p>
        <div className="sheet-foot">
          <span />
          <button className="btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
