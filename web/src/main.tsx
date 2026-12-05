import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { PowerSyncContext } from '@powersync/react';
import { registerSW } from 'virtual:pwa-register';
import { db, requestPersistentStorage } from './data/db';
import { startSync, watchAuth } from './data/sync';
import App from './App';
import './ds/fonts';
import './ds/tokens.css';
import './ds/ds.css';
import './styles.css';
import { applyTheme } from './ds/theme';
import { runMigrations } from './data/migrations';

// Offline support: cache the app and update quietly in the background.
registerSW({ immediate: true });
applyTheme();

const root = createRoot(document.getElementById('root')!);

const path = location.pathname.replace(/\/+$/, '');

if (path === '/oauth/consent') {
  // Where Claude (or another app) asks to use your Daybook. Loaded on demand.
  const OAuthConsent = lazy(() => import('./ui/OAuthConsent'));
  root.render(
    <StrictMode>
      <Suspense fallback={null}>
        <OAuthConsent />
      </Suspense>
    </StrictMode>,
  );
} else if (path === '/styleguide') {
  // Hidden design-system page. Loaded on demand so the app bundle doesn't grow.
  const Styleguide = lazy(() => import('./ds/Styleguide'));
  root.render(
    <StrictMode>
      <Suspense fallback={null}>
        <Styleguide />
      </Suspense>
    </StrictMode>,
  );
} else {
  requestPersistentStorage();
  runMigrations().catch((e) => console.error('Migration skipped, data untouched:', e));
  watchAuth();
  startSync();
  root.render(
    <StrictMode>
      <PowerSyncContext.Provider value={db}>
        <App />
      </PowerSyncContext.Provider>
    </StrictMode>,
  );
}
