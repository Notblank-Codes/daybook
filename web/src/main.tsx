import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PowerSyncContext } from '@powersync/react';
import { registerSW } from 'virtual:pwa-register';
import { db, requestPersistentStorage } from './data/db';
import { startSync, watchAuth } from './data/sync';
import App from './App';
import './styles.css';

// Offline support: cache the app and update quietly in the background.
registerSW({ immediate: true });
requestPersistentStorage();
watchAuth();
startSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PowerSyncContext.Provider value={db}>
      <App />
    </PowerSyncContext.Provider>
  </StrictMode>,
);
