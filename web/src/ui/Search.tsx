import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@powersync/react';
import { highlight, searchQuery, snippet, type SearchFilter, type SearchHit } from '../core/search';
import { friendlyDate, longDate } from '../core/dates';
import { Icon } from '../ds/icons';
import { TypeDot } from '../ds/components';

const FILTERS: { value: SearchFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'do', label: 'To do' },
  { value: 'buy', label: 'Buy' },
  { value: 'plan', label: 'Plans' },
  { value: 'journal', label: 'Journal' },
];
const GROUPS: { kinds: SearchHit['kind'][]; label: string }[] = [
  { kinds: ['do'], label: 'To do' },
  { kinds: ['buy'], label: 'Buy' },
  { kinds: ['plan', 'plan_step'], label: 'Plans' },
  { kinds: ['journal'], label: 'Journal' },
];
const DOT: Record<SearchHit['kind'], 'do' | 'buy' | 'plan' | 'journal'> = { do: 'do', buy: 'buy', plan: 'plan', plan_step: 'plan', journal: 'journal' };

function Marked({ text, q }: { text: string; q: string }) {
  return (
    <>
      {highlight(text, q).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
    </>
  );
}

function meta(h: SearchHit): string {
  const bits: string[] = [];
  if (h.kind === 'journal') return h.date ? longDate(h.date) : '';
  if (h.kind === 'plan') bits.push('Plan');
  if (h.status === 'done') bits.push('Done');
  if (h.status === 'someday') bits.push('Someday');
  if (h.status === 'archived') bits.push('Archived');
  if (h.date) bits.push(friendlyDate(h.date));
  if (h.kind === 'plan_step' && h.detail) bits.push(h.detail);
  return bits.join(' · ');
}

/** Cmd+K (or the search button): find anything on this device, with type filters. */
export function Search({ onPick, onClose }: { onPick: (h: SearchHit) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(text), 100);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    input.current?.focus();
  }, []);

  const query = searchQuery(q, filter);
  const rows = useQuery<SearchHit>(query?.sql ?? 'SELECT NULL LIMIT 0', query?.params ?? []).data;
  const grouped = GROUPS.map((g) => ({ ...g, hits: rows.filter((r) => g.kinds.includes(r.kind)) })).filter((g) => g.hits.length);
  const flat = grouped.flatMap((g) => g.hits);
  useEffect(() => {
    setActive(0);
  }, [q, filter]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(flat.length - 1, a + 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1));
    else if (e.key === 'Enter' && flat[active]) onPick(flat[active]);
    else if (e.key === 'Escape') onClose();
    else if (e.key === 'Tab' && !e.shiftKey && document.activeElement === input.current) {
      // Tab cycles the filter while typing, so the keyboard never has to leave the box.
      const i = FILTERS.findIndex((f) => f.value === filter);
      setFilter(FILTERS[(i + 1) % FILTERS.length].value);
    } else return;
    e.preventDefault();
  };

  let n = -1;
  return (
    <div className="sheet-backdrop search-backdrop" onClick={onClose}>
      <div className="sheet search" role="dialog" aria-modal="true" aria-label="Search" onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="search-box">
          <Icon name="search" size={20} />
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            placeholder="Search everything"
            aria-label="Search everything"
            aria-controls="search-results"
            aria-activedescendant={flat[active] ? `sr-${flat[active].id}` : undefined}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="search-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
        <div className="search-filters" role="radiogroup" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f.value} role="radio" aria-checked={filter === f.value} className={'chip' + (filter === f.value ? ' chip-on' : '')} onClick={() => setFilter(f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="search-results" id="search-results" role="listbox" ref={list} aria-label="Results">
          {!query && <p className="search-empty">Find any to-do, Buy item, plan or journal line. Everything is searched on this device, so it works offline.</p>}
          {query && flat.length === 0 && <p className="search-empty">Nothing matches “{q.trim()}”.</p>}
          {grouped.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h3 className="search-group">{g.label}</h3>
              {g.hits.map((h) => {
                n++;
                const i = n;
                const m = meta(h);
                return (
                  <div
                    key={h.kind + h.id}
                    id={`sr-${h.id}`}
                    role="option"
                    aria-selected={i === active}
                    className={'search-hit' + (h.status === 'done' ? ' search-hit-done' : '')}
                    onClick={() => onPick(h)}
                    onMouseMove={() => i !== active && setActive(i)}
                  >
                    <TypeDot kind={DOT[h.kind]} />
                    <span className="search-text">
                      <span className="search-title">
                        <Marked text={h.kind === 'journal' ? snippet(h.title, q) : h.title} q={q} />
                      </span>
                      {m && <span className="search-meta">{m}</span>}
                      {h.kind !== 'plan_step' && h.kind !== 'journal' && h.detail && (
                        <span className="search-meta">
                          <Marked text={snippet(h.detail, q, 80)} q={q} />
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
