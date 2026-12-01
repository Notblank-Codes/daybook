import { PowerSyncDatabase } from '@powersync/web';
import { AppSchema } from './schema';

// One local database per device. In M1 we never call db.connect(), so every write is
// kept on the device and also queued in PowerSync's upload queue; when sync is switched
// on in M2, those queued writes upload automatically. Nothing needs migrating.
export const db = new PowerSyncDatabase({
  schema: AppSchema,
  database: { dbFilename: 'daybook.sqlite' },
});

/** Ask the browser not to clear our storage under pressure (matters most on iPhone). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
