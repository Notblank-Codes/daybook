// Hidden route: /styleguide. Renders every token and component in the current theme.
import './fonts';
import './tokens.css';
import './ds.css';
import './styleguide.css';
import { useEffect, useState } from 'react';
import { contrast, REQUIRED_PAIRS } from './contrast';
import { ICON_NAMES, Icon } from './icons';
import { applyTheme, getThemePref, setThemePref, type ThemePref } from './theme';
import {
  Button, CaptureBar, Chip, EmptyState, IconButton, ItemRowView, KIND_LABEL, List, Money, MoodPicker, NavItem,
  PlanCard, ProgressBar, ProgressRing, SectionHeader, Segmented, Sheet, SyncStatus, TextField, Toast, TypeDot,
  type Kind, type SyncState,
} from './components';

const COLORS = ['bg', 'surface-1', 'surface-2', 'border', 'control-border', 'text-primary', 'text-secondary', 'text-tertiary', 'accent', 'accent-soft', 'on-accent', 'success', 'danger', 'danger-soft', 'warning', 'warning-soft', 'star'];
const KINDS: Kind[] = ['do', 'buy', 'plan', 'journal'];
const TYPE = [
  ['2xl', 'Display 36/42 serif', 'ds-display', 'Good evening, Delodun'],
  ['xl', 'Title 28/34 serif', 'ds-title', 'Trip to Abuja'],
  ['lg', 'Heading 20/28 serif', 'ds-heading', 'What went well today?'],
  ['md', 'Body 16/24 sans', 'ds-body', 'Call mum about Sunday lunch'],
  ['sm', 'Small 14/20 sans', 'ds-small', 'Tomorrow 9:00 · Trip to Abuja'],
  ['xs', 'Caption 12/16 sans', 'ds-caption', 'Synced 2 minutes ago'],
];
const SPACE = [1, 2, 3, 4, 5, 6, 7];
const SYNC: SyncState[] = [{ kind: 'off' }, { kind: 'synced' }, { kind: 'syncing' }, { kind: 'offline', pending: 3 }, { kind: 'error', detail: 'server paused' }];
const SECTIONS = ['Colour', 'Type colours', 'Typography', 'Space and shape', 'Icons', 'Controls', 'Rows and lists', 'Feedback', 'Today preview', 'Plans and Buy', 'Journal', 'Navigation'];

function useVar(name: string, theme: string) {
  const [v, setV] = useState('');
  useEffect(() => setV(getComputedStyle(document.documentElement).getPropertyValue(`--ds-${name}`).trim()), [name, theme]);
  return v;
}

function Swatch({ name, theme }: { name: string; theme: string }) {
  const v = useVar(name, theme);
  const bg = useVar('bg', theme);
  const checks = REQUIRED_PAIRS.filter(([fg]) => fg === name);
  const worst = checks.length ? Math.min(...checks.map(([, b]) => contrast(v || '#000', getComputedStyle(document.documentElement).getPropertyValue(`--ds-${b}`).trim() || '#000'))) : null;
  return (
    <div className="sg-swatch">
      <span className="sg-chip" style={{ background: `var(--ds-${name})` }} />
      <code>--ds-{name}</code>
      <span className="ds-caption">{v}</span>
      {worst != null && <span className="ds-caption">lowest {worst.toFixed(1)}:1</span>}
      {worst == null && v && bg && <span className="ds-caption">&nbsp;</span>}
    </div>
  );
}

export default function Styleguide() {
  const [pref, setPref] = useState<ThemePref>(getThemePref());
  const [checked, setChecked] = useState<Record<string, boolean>>({ c: true });
  const [focus, setFocus] = useState<Record<string, boolean>>({ a: true });
  const [mood, setMood] = useState<number | null>(4);
  const [kind, setKind] = useState<Kind>('buy');
  const [open, setOpen] = useState(true);
  const [toast, setToast] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState('');
  const [nav, setNav] = useState('today');
  const themeKey = pref + (matchMedia('(prefers-color-scheme: dark)').matches ? 'd' : 'l');

  useEffect(() => {
    document.title = 'Daybook styleguide';
    document.body.classList.add('ds-root');
    applyTheme(pref);
  }, [pref]);

  const row = (id: string, title: string, meta?: string, k?: Kind, star = true) => (
    <ItemRowView key={id} title={title} meta={meta} kind={k} showKind={!!k} done={!!checked[id]} focused={!!focus[id]} showStar={star} checkable={k !== 'journal'}
      onToggle={() => setChecked({ ...checked, [id]: !checked[id] })} onStar={() => setFocus({ ...focus, [id]: !focus[id] })} onOpen={() => setSheet(true)} />
  );

  return (
    <div className="sg ds-root">
      <aside className="sg-side">
        <p className="ds-heading">Daybook</p>
        <p className="ds-caption">Design system v2</p>
        <nav aria-label="Styleguide sections">
          {SECTIONS.map((s) => (
            <a key={s} href={`#${s.replace(/\s+/g, '-').toLowerCase()}`}>{s}</a>
          ))}
        </nav>
      </aside>
      <main className="sg-main">
        <header className="sg-head">
          <div>
            <p className="ds-eyebrow">Hidden route · /styleguide</p>
            <h1 className="ds-display">Daybook design system</h1>
            <p className="ds-small">Calm, warm and personal. Serif for the personal parts, sans for the tools. Every value below is a token.</p>
          </div>
          <Segmented label="Theme" value={pref} onChange={(v) => { setThemePref(v); setPref(v); }}
            options={[{ value: 'system', label: 'System' }, { value: 'paper', label: 'Paper' }, { value: 'night', label: 'Night' }]} />
        </header>

        <section id="colour">
          <h2 className="sg-h">Colour</h2>
          <p className="ds-small">Surfaces step up in lightness instead of using shadows. Every text and icon pair is checked for WCAG AA (4.5:1 text, 3:1 icons and control edges) by an automated test.</p>
          <div className="sg-grid">{COLORS.map((c) => <Swatch key={c} name={c} theme={themeKey} />)}</div>
        </section>

        <section id="type-colours">
          <h2 className="sg-h">Type colours</h2>
          <p className="ds-small">Used sparingly: a dot, a chip outline, a tab tint, the left edge of a card. Never a full background.</p>
          <div className="sg-grid">{KINDS.map((k) => <Swatch key={k} name={k} theme={themeKey} />)}</div>
          <div className="sg-row">{KINDS.map((k) => <span key={k} className="sg-inline"><TypeDot kind={k} /> {KIND_LABEL[k]}</span>)}</div>
        </section>

        <section id="typography">
          <h2 className="sg-h">Typography</h2>
          <p className="ds-small">Newsreader (serif) and Inter (sans), both SIL Open Font License, self-hosted so they work offline. Money uses tabular numerals.</p>
          <div className="sg-type">
            {TYPE.map(([k, label, cls, sample]) => (
              <div key={k} className="sg-type-row">
                <span className="ds-caption">{label}</span>
                <span className={cls}>{sample}</span>
              </div>
            ))}
            <div className="sg-type-row">
              <span className="ds-caption">Journal text 20/28 serif</span>
              <span className="ds-journal-text">Long day, but the drive home with the windows down was perfect.</span>
            </div>
            <div className="sg-type-row">
              <span className="ds-caption">Tabular money</span>
              <span className="sg-money">
                <Money kobo={4500000} /><br /><Money kobo={1250000} /><br /><Money kobo={11100000} />
              </span>
            </div>
          </div>
        </section>

        <section id="space-and-shape">
          <h2 className="sg-h">Space and shape</h2>
          <div className="sg-space">
            {SPACE.map((s) => (
              <div key={s} className="sg-space-row">
                <code>space-{s}</code>
                <span className="sg-space-bar" style={{ width: `var(--ds-space-${s})` }} />
                <span className="ds-caption">{[4, 8, 12, 16, 24, 32, 48][s - 1]}px</span>
              </div>
            ))}
          </div>
          <div className="sg-row">
            <div className="sg-radius" style={{ borderRadius: 'var(--ds-radius-sm)' }}>sm 6</div>
            <div className="sg-radius" style={{ borderRadius: 'var(--ds-radius-row)' }}>row 10</div>
            <div className="sg-radius" style={{ borderRadius: 'var(--ds-radius-card)' }}>card 16</div>
            <div className="sg-radius sg-elev-sheet">sheet shadow</div>
            <div className="sg-radius sg-elev-toast">toast shadow</div>
          </div>
          <p className="ds-small">Minimum tap target 44×44. Rows 56 high, Buy store rows 64.</p>
        </section>

        <section id="icons">
          <h2 className="sg-h">Icons</h2>
          <p className="ds-small">Lucide (ISC licence), outline, 1.75 stroke on a 24 grid. Only these {ICON_NAMES.length} are shipped.</p>
          <div className="sg-icons">
            {ICON_NAMES.map((n) => (
              <div key={n} className="sg-icon"><Icon name={n} size={24} /><span className="ds-caption">{n}</span></div>
            ))}
          </div>
        </section>

        <section id="controls">
          <h2 className="sg-h">Controls</h2>
          <div className="sg-row">
            <Button>Save</Button>
            <Button variant="quiet" icon="calendar">Pick a date</Button>
            <Button variant="ghost" icon="send">Send to Today</Button>
            <Button variant="danger" icon="trash">Delete</Button>
            <Button disabled>Disabled</Button>
            <IconButton icon="search" label="Search" />
            <IconButton icon="more" label="More" />
          </div>
          <h3 className="sg-sub">Type chips (after capture, in the editor)</h3>
          <div className="sg-row">
            {KINDS.map((k) => <Chip key={k} kind={k} selected={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]}</Chip>)}
          </div>
          <h3 className="sg-sub">Capture bar</h3>
          <div className="sg-capture">
            <CaptureBar placeholder="Add anything…" value={text} onChange={setText} />
            <SyncStatus state={{ kind: 'synced' }} compact />
            <IconButton icon="more" label="Menu" />
          </div>
          <div className="sg-capture">
            <CaptureBar placeholder="One line about today…" />
            <SyncStatus state={{ kind: 'offline', pending: 2 }} compact />
            <IconButton icon="more" label="Menu" />
          </div>
          <h3 className="sg-sub">Fields</h3>
          <div className="sg-fields">
            <TextField label="Email" type="email" placeholder="you@example.com" />
            <TextField label="Password" type="password" placeholder="8+ characters" hint="Show or hide with the eye." />
          </div>
          <h3 className="sg-sub">Segmented and mood</h3>
          <div className="sg-row">
            <Segmented label="Price is" value={'total'} onChange={() => {}} options={[{ value: 'unit', label: 'Per unit' }, { value: 'total', label: 'Total' }]} />
            <MoodPicker value={mood} onChange={setMood} />
          </div>
        </section>

        <section id="rows-and-lists">
          <h2 className="sg-h">Rows and lists</h2>
          <SectionHeader title="Focus" count={2} />
          <List>
            {row('a', 'Finish the budget sheet', '9:00 · Trip to Abuja')}
            {row('b', 'Call mum', 'Tomorrow')}
            {row('c', 'Water the plants')}
          </List>
          <SectionHeader title="Mixed list (search results)" />
          <List>
            {row('d', 'Rice', '2 bags · ₦45,000', 'buy', false)}
            {row('e', 'Book flight', 'Trip to Abuja', 'plan', false)}
            {row('f', 'Pay NEPA bill', 'Today', 'do')}
            {row('g', 'Long day but good 🙂', '1 Dec', 'journal', false)}
          </List>
          <SectionHeader title="Coming up" count={6} open={open} onToggle={() => setOpen(!open)} />
          {open && <List>{row('h', 'Dentist', 'Fri 10:30 · Repeats every 6 months')}</List>}
        </section>

        <section id="feedback">
          <h2 className="sg-h">Feedback</h2>
          <h3 className="sg-sub">Sync status, every state</h3>
          <div className="sg-row">{SYNC.map((s) => <SyncStatus key={s.kind} state={s} />)}</div>
          <h3 className="sg-sub">Undo toast (5 s, above the tab bar, overlays without moving content)</h3>
          <Toast static message="Deleted “Pay NEPA bill”" action="Undo" />
          <div className="sg-row" style={{ marginTop: 'var(--ds-space-3)' }}>
            <Button variant="quiet" onClick={() => setToast(Date.now())}>Show a live toast</Button>
            <Button variant="quiet" onClick={() => setSheet(true)}>Open a sheet</Button>
          </div>
          {toast > 0 && <Toast key={toast} message="Saved as Buy · rice · 2 bags · ₦45,000" action="Undo" onAction={() => setToast(0)} />}
          <h3 className="sg-sub">Progress</h3>
          <div className="sg-row">
            <ProgressRing done={2} total={4} />
            <ProgressRing done={4} total={4} />
            <div style={{ flex: 1, minWidth: 160 }}><ProgressBar value={0.6} label="Plan progress" /></div>
          </div>
          <h3 className="sg-sub">Empty state</h3>
          <EmptyState title="A clear day.">Add anything above. Your capture tips live in Settings.</EmptyState>
        </section>

        <section id="today-preview">
          <h2 className="sg-h">Today preview</h2>
          <p className="ds-small">How the pieces compose. Not wired to data yet.</p>
          <div className="sg-phone">
            <div className="sg-capture">
              <CaptureBar placeholder="Add anything…" />
              <SyncStatus state={{ kind: 'synced' }} compact />
              <IconButton icon="more" label="Menu" />
            </div>
            <div className="sg-today-head">
              <div>
                <p className="ds-eyebrow">Tuesday, 1 December</p>
                <h1 className="ds-title">Good evening</h1>
                <p className="ds-small">2 of 4 focus done · 3 on Buy list</p>
              </div>
              <ProgressRing done={2} total={4} />
            </div>
            <SectionHeader title="Focus" />
            <List>
              <ItemRowView title="Finish the budget sheet" meta="Trip to Abuja" focused />
              <ItemRowView title="Call mum" meta="9:00" focused done />
            </List>
            <SectionHeader title="Due today" />
            <List><ItemRowView title="Pay NEPA bill" meta="Repeats monthly" /></List>
            <SectionHeader title="Coming up" count={5} open={false} onToggle={() => {}} />
            <SectionHeader title="Done today" count={3} open={false} onToggle={() => {}} />
          </div>
        </section>

        <section id="plans-and-buy">
          <h2 className="sg-h">Plans and Buy</h2>
          <div className="sg-two">
            <div className="sg-stack">
              <PlanCard title="Trip to Abuja" date="1 Mar" done={2} total={5} next="Book flight" />
              <PlanCard title="Renew passport" done={0} total={0} />
            </div>
            <div>
              <p className="ds-small"><Money kobo={4500000} /> spent · <Money kobo={6600000} /> left</p>
              <List>
                <ItemRowView big title="Rice" meta={<>2 bags · <Money kobo={4500000} /></>} showStar={false} />
                <ItemRowView big title="Tomatoes" meta={<>1 basket · <Money kobo={1500000} /></>} showStar={false} />
                <ItemRowView big done title="Detergent" meta="Every 2 weeks" showStar={false} />
              </List>
            </div>
          </div>
        </section>

        <section id="journal">
          <h2 className="sg-h">Journal</h2>
          <p className="ds-heading sg-italic">What went well today?</p>
          <div className="sg-journal">
            <span aria-hidden="true">🙂</span>
            <p className="ds-journal-text">Long day, but the drive home with the windows down was perfect.</p>
          </div>
          <p className="ds-small"><TypeDot kind="do" /> Done: Pay NEPA bill · Call mum</p>
        </section>

        <section id="navigation">
          <h2 className="sg-h">Navigation</h2>
          <div className="sg-two">
            <div className="sg-sidebar-demo">
              <NavItem icon="today" label="Today" kind="do" active={nav === 'today'} onClick={() => setNav('today')} />
              <NavItem icon="buy" label="Buy" kind="buy" badge={3} active={nav === 'buy'} onClick={() => setNav('buy')} />
              <NavItem icon="plans" label="Plans" kind="plan" active={nav === 'plans'} onClick={() => setNav('plans')} />
              <NavItem icon="journal" label="Journal" kind="journal" active={nav === 'journal'} onClick={() => setNav('journal')} />
              <NavItem icon="search" label="Search" active={nav === 'search'} onClick={() => setNav('search')} />
              <NavItem icon="settings" label="Settings" active={nav === 'settings'} onClick={() => setNav('settings')} />
            </div>
            <div>
              <p className="ds-small">Phone: bottom tabs. Mac and tablet (900 px and up): this sidebar, content up to 720 px, and a right panel on Today.</p>
              <nav className="ds-tabbar sg-tabbar" aria-label="Tabs demo">
                {([['today', 'Today', 'do'], ['buy', 'Buy', 'buy'], ['plans', 'Plans', 'plan'], ['journal', 'Journal', 'journal']] as const).map(([i, l, k]) => (
                  <button key={i} className={`ds-tab ds-k-${k}` + (nav === i ? ' ds-tab-on' : '')} onClick={() => setNav(i)} aria-current={nav === i ? 'page' : undefined}>
                    <Icon name={i} size={22} />{l}
                  </button>
                ))}
              </nav>
            </div>
          </div>
        </section>
      </main>
      {sheet && (
        <Sheet title="Edit item" onClose={() => setSheet(false)}>
          <p className="ds-heading">Pay NEPA bill</p>
          <div className="sg-row" style={{ margin: 'var(--ds-space-3) 0' }}>
            <Chip>Today</Chip><Chip>Tomorrow</Chip><Chip>Pick a date</Chip><Chip>Someday</Chip>
          </div>
          <div className="sg-row" style={{ justifyContent: 'space-between' }}>
            <Button variant="danger" icon="trash">Delete</Button>
            <Button onClick={() => setSheet(false)}>Done</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
