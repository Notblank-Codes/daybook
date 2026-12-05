import { useCallback, useEffect, useState } from 'react';
import { Capture } from './ui/Capture';
import { Today } from './screens/Today';
import { Buy } from './screens/Buy';
import { Plans } from './screens/Plans';
import { Journal } from './screens/Journal';
import { Settings } from './screens/Settings';
import type { ItemKind } from './core/parse';
import { SyncDot } from './ui/SyncDot';
import { UndoToast } from './ui/UndoToast';
import { TodayAside } from './ui/TodayAside';
import { Icon, type IconName } from './ds/icons';
import { IconButton } from './ds/components';
import { ShortcutHelp, useShortcuts } from './ui/useShortcuts';
import { Search } from './ui/Search';
import { ItemSheet } from './ui/ItemSheet';
import type { Row } from './ui/ItemRow';
import type { SearchHit } from './core/search';
import { requestOpen } from './ui/nav';
import { db } from './data/db';
import { ReminderBanner } from './ui/Reminders';

type Tab = 'today' | 'buy' | 'plans' | 'journal' | 'settings';
const TABS: { id: Exclude<Tab, 'settings'>; label: string; icon: IconName; kind: ItemKind }[] = [
  { id: 'today', label: 'Today', icon: 'today', kind: 'do' },
  { id: 'buy', label: 'Buy', icon: 'buy', kind: 'buy' },
  { id: 'plans', label: 'Plans', icon: 'plans', kind: 'plan' },
  { id: 'journal', label: 'Journal', icon: 'journal', kind: 'journal' },
];

/** Read launch parameters: home screen shortcuts (?tab=buy) and the Android share sheet (?text=…). */
function readLaunch(): { tab: Tab; text?: string; focus: boolean; item?: string } {
  const p = new URLSearchParams(location.search);
  const tab = (TABS.find((t) => t.id === p.get('tab'))?.id ?? 'today') as Tab;
  const shared = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ').trim();
  const text = p.get('add') || shared || undefined;
  // Leave other pages' parameters alone (the Claude consent page needs its authorization_id).
  if (location.search && !location.pathname.startsWith('/oauth/')) history.replaceState(null, '', location.pathname);
  return { tab, text, focus: p.has('add') || p.has('capture') || !!shared, item: p.get('item') ?? undefined };
}

const launch = readLaunch();

export default function App() {
  const [tab, setTab] = useState<Tab>(launch.tab);
  const [lastTab, setLastTab] = useState<Exclude<Tab, 'settings'>>('today');

  useEffect(() => {
    window.scrollTo(0, 0);
    if (tab !== 'settings') setLastTab(tab);
  }, [tab]);

  const current = TABS.find((t) => t.id === (tab === 'settings' ? lastTab : tab))!;
  const go = (t: Tab) => setTab(t);
  // Opened from a password-reset email: go straight to Settings, where the new-password form is.
  useEffect(() => {
    const r = () => setTab('settings');
    addEventListener('daybook:recovery', r);
    return () => removeEventListener('daybook:recovery', r);
  }, []);
  const goTab = useCallback((i: number) => setTab(TABS[i].id), []);
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<Row | null>(null);
  const openSearch = useCallback(() => setSearching(true), []);
  const { help, openHelp, closeHelp } = useShortcuts({ goTab, search: openSearch });

  // Tapped a reminder: open that item (launch link, or a message from the service worker).
  const openItem = useCallback(async (id: string) => {
    const row = await db.getOptional<Row>(
      `SELECT items.*, (SELECT title FROM plans WHERE plans.id = items.plan_id) AS plan_title FROM items WHERE id = ?`,
      [id],
    );
    if (row) setFound(row);
  }, []);
  useEffect(() => {
    if (launch.item) openItem(launch.item);
    const m = (e: MessageEvent) => e.data?.type === 'daybook:open-item' && openItem(e.data.id);
    navigator.serviceWorker?.addEventListener('message', m);
    return () => navigator.serviceWorker?.removeEventListener('message', m);
  }, [openItem]);

  async function pick(h: SearchHit) {
    setSearching(false);
    if (h.kind === 'plan') {
      setTab('plans');
      requestOpen('plan', h.id);
    } else if (h.kind === 'journal') {
      setTab('journal');
      if (h.date) requestOpen('journal', h.date);
    } else await openItem(h.id);
  }

  return (
    <div className={`app app-${tab}`}>
      {/* Mac and tablet: a sidebar instead of bottom tabs. */}
      <aside className="sidebar" aria-label="Sections">
        <p className="brand">Daybook</p>
        <nav className="side-nav">
          {TABS.map((t) => (
            <button key={t.id} className={`side-item ds-k-${t.kind}` + (t.id === tab ? ' side-on' : '')} aria-current={t.id === tab ? 'page' : undefined} onClick={() => go(t.id)}>
              <Icon name={t.icon} size={22} />
              {t.label}
            </button>
          ))}
          <button className="side-item" onClick={openSearch}>
            <Icon name="search" size={22} />
            Search
            <kbd className="side-kbd">⌘K</kbd>
          </button>
          <button className={'side-item' + (tab === 'settings' ? ' side-on' : '')} aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => go('settings')}>
            <Icon name="settings" size={22} />
            Settings
          </button>
        </nav>
        <button className="side-keys" onClick={openHelp}>
          <kbd>?</kbd> Keyboard shortcuts
        </button>
      </aside>

      <div className="main-col">
        <div className="top">
          {/* Same structure on every screen: capture, sync status, menu. */}
          <Capture defaultKind={current.kind} autoFocus={launch.focus} initialText={launch.text} />
          <IconButton icon="search" label="Search" className="top-search" onClick={openSearch} />
          <SyncDot onClick={() => go('settings')} />
          <IconButton icon="more" label="Settings" className="top-menu" onClick={() => go('settings')} />
        </div>
        <ReminderBanner onOpen={setFound} />
        <main>
          {tab === 'today' && <Today goBuy={() => go('buy')} />}
          {tab === 'buy' && <Buy />}
          {tab === 'plans' && <Plans />}
          {tab === 'journal' && <Journal />}
          {tab === 'settings' && <Settings close={() => go(lastTab)} />}
        </main>
      </div>

      {tab === 'today' && <TodayAside goBuy={() => go('buy')} goJournal={() => go('journal')} goPlans={() => go('plans')} />}

      <nav className="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ds-k-${t.kind}` + (t.id === tab ? ' tab-on' : '')} aria-current={t.id === tab ? 'page' : undefined} onClick={() => go(t.id)}>
            <Icon name={t.icon} size={24} />
            {t.label}
          </button>
        ))}
      </nav>
      <UndoToast />
      {help && <ShortcutHelp onClose={closeHelp} />}
      {searching && <Search onPick={pick} onClose={() => setSearching(false)} />}
      {found && <ItemSheet key={found.id} item={found} onClose={() => setFound(null)} />}
    </div>
  );
}
