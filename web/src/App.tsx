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

type Tab = 'today' | 'buy' | 'plans' | 'journal' | 'settings';
const TABS: { id: Exclude<Tab, 'settings'>; label: string; icon: IconName; kind: ItemKind }[] = [
  { id: 'today', label: 'Today', icon: 'today', kind: 'do' },
  { id: 'buy', label: 'Buy', icon: 'buy', kind: 'buy' },
  { id: 'plans', label: 'Plans', icon: 'plans', kind: 'plan' },
  { id: 'journal', label: 'Journal', icon: 'journal', kind: 'journal' },
];

/** Read launch parameters: home screen shortcuts (?tab=buy) and the Android share sheet (?text=…). */
function readLaunch(): { tab: Tab; text?: string; focus: boolean } {
  const p = new URLSearchParams(location.search);
  const tab = (TABS.find((t) => t.id === p.get('tab'))?.id ?? 'today') as Tab;
  const shared = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ').trim();
  const text = p.get('add') || shared || undefined;
  if (location.search) history.replaceState(null, '', location.pathname);
  return { tab, text, focus: p.has('add') || p.has('capture') || !!shared };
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
  const goTab = useCallback((i: number) => setTab(TABS[i].id), []);
  const { help, openHelp, closeHelp } = useShortcuts({ goTab });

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
          <SyncDot onClick={() => go('settings')} />
          <IconButton icon="more" label="Settings" className="top-menu" onClick={() => go('settings')} />
        </div>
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
    </div>
  );
}
