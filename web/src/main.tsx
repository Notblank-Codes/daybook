import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { PowerSyncContext } from '@powersync/react';
import { registerSW } from 'virtual:pwa-register';
import { db, requestPersistentStorage } from './data/db';
import { startSync, watchAuth } from './data/sync';
import App from './App';
import './styles.css';

// Offline support: cache the app and update quietly in the background.
registerSW({ immediate: true });

const root = createRoot(document.getElementById('root')!);

if (location.pathname.replace(/\/+$/, '') === '/styleguide') {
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
