// Versioned local data migrations. Before any version change we save a full JSON backup on the
// device (IndexedDB, last 3 kept), so nothing can be lost. Migrations never delete data.
//
// v1: M1 schema.
// v2: items.unit and items.price_basis (Buy editor). Additive: PowerSync stores rows as JSON, so
//     old rows simply read NULL for the new columns; no rewrite is needed.
// v3: items.remind_before (item editor reminder). Additive; NULL means "at the time", which is
//     exactly what older timed items meant.
// v4: items.position (plan step order). Additive.
export const SCHEMA_VERSION = 4;
const KEY = 'daybook.schemaVersion';

export interface MigrationDeps {
  getVersion: () => number;
  setVersion: (v: number) => void;
  backup: (label: string) => Promise<void>;
  steps: Record<number, () => Promise<void>>; // step n migrates n-1 -> n
}

export async function migrate(deps: MigrationDeps, target = SCHEMA_VERSION): Promise<number> {
  let v = deps.getVersion();
  if (v >= target) return v;
  await deps.backup(`before-v${target}`); // always first; if it throws, nothing migrates
  while (v < target) {
    await deps.steps[v + 1]?.();
    v += 1;
    deps.setVersion(v);
  }
  return v;
}

// ---- Backups in IndexedDB (separate from the app database, survives a broken migration). ----
const DB = 'daybook-backups';
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('backups');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function saveBackup(label: string, json: string) {
  const d = await idb();
  const key = `${new Date().toISOString()} ${label}`;
  await new Promise<void>((res, rej) => {
    const tx = d.transaction('backups', 'readwrite');
    const store = tx.objectStore('backups');
    store.put(json, key);
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      const all = (keys.result as string[]).sort();
      for (const k of all.slice(0, Math.max(0, all.length - 3))) store.delete(k);
    };
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
export async function listBackups(): Promise<{ key: string; json: string }[]> {
  const d = await idb();
  return new Promise((res, rej) => {
    const tx = d.transaction('backups', 'readonly');
    const store = tx.objectStore('backups');
    const out: { key: string; json: string }[] = [];
    const cur = store.openCursor();
    cur.onsuccess = () => {
      const c = cur.result;
      if (c) {
        out.push({ key: String(c.key), json: c.value as string });
        c.continue();
      } else res(out.reverse());
    };
    cur.onerror = () => rej(cur.error);
  });
}

/** Run at app start. A fresh install (no data yet) just records the version. */
export async function runMigrations() {
  const { exportJson } = await import('./export');
  const { db } = await import('./db');
  const stored = Number(localStorage.getItem(KEY) ?? 0);
  const hasData = !!(await db.getOptional(`SELECT id FROM items UNION ALL SELECT id FROM plans UNION ALL SELECT id FROM journal_entries LIMIT 1`));
  return migrate({
    getVersion: () => (stored || (hasData ? 1 : SCHEMA_VERSION)),
    setVersion: (v) => localStorage.setItem(KEY, String(v)),
    backup: async (label) => saveBackup(label, await exportJson()),
    steps: { 2: async () => {}, 3: async () => {}, 4: async () => {} },
  });
}
