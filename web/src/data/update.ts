import { registerSW } from 'virtual:pwa-register';

/**
 * Keeps the installed app (iPhone/Android home screen, Mac) on the latest version.
 *
 * Why this exists: browsers only look for a new service worker when the page is
 * loaded. A home screen app is usually resumed from memory, not loaded, so it
 * could run an old version for weeks. Here we also check whenever the app comes
 * back to the screen, when the network returns, and every 30 minutes while open.
 *
 * When a new version has taken over, the page reloads, but never under the
 * person's hands: not while they are typing or have a sheet open. It waits for
 * that to end, or for the app to go to the background.
 */

const CHECK_EVERY_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;
const FLAG = 'daybook.updated';

let reg: ServiceWorkerRegistration | undefined;
let lastCheck = 0;
let reloading = false;

/** True when a reload now would lose something: typed text or an open sheet. */
export function busy(doc: Document = document): boolean {
  const el = doc.activeElement as HTMLElement | null;
  if (el?.isContentEditable) return true;
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value.trim() !== '') return true;
  for (const t of Array.from(doc.querySelectorAll('textarea'))) if (t.value.trim() !== '') return true;
  return !!doc.querySelector('[role="dialog"][aria-modal="true"]');
}

function reloadWhenSafe() {
  const attempt = () => {
    if (reloading) return;
    if (document.visibilityState === 'visible' && busy()) return;
    reloading = true;
    try {
      sessionStorage.setItem(FLAG, '1');
    } catch {
      /* private mode: no toast, still update */
    }
    location.reload();
  };
  attempt();
  if (reloading) return;
  document.addEventListener('visibilitychange', attempt);
  document.addEventListener('focusout', () => setTimeout(attempt, 400));
  document.addEventListener('click', () => setTimeout(attempt, 400));
  setInterval(attempt, 5000);
}

async function check(force = false): Promise<void> {
  if (!reg || !navigator.onLine) return;
  const now = Date.now();
  if (!force && now - lastCheck < MIN_GAP_MS) return;
  lastCheck = now;
  try {
    await reg.update();
  } catch {
    /* offline or server hiccup: try again next time */
  }
}

/** Settings "Check for updates". Resolves to what happened. */
export async function checkForUpdate(): Promise<'updating' | 'latest' | 'offline' | 'unsupported'> {
  if (!reg) return 'unsupported';
  if (!navigator.onLine) return 'offline';
  await check(true);
  return reg.installing || reg.waiting ? 'updating' : 'latest';
}

/** Shows "Updated" once after an update reload. */
export function takeUpdatedFlag(): boolean {
  try {
    const v = sessionStorage.getItem(FLAG) === '1';
    sessionStorage.removeItem(FLAG);
    return v;
  } catch {
    return false;
  }
}

export function startUpdates() {
  registerSW({
    immediate: true,
    onNeedReload: reloadWhenSafe,
    onRegisteredSW(_url, r) {
      if (!r) return;
      reg = r;
      lastCheck = Date.now(); // registering just checked
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
      window.addEventListener('pageshow', () => check());
      window.addEventListener('focus', () => check());
      window.addEventListener('online', () => check(true));
      setInterval(() => {
        if (document.visibilityState === 'visible') check(true);
      }, CHECK_EVERY_MS);
    },
  });
}
