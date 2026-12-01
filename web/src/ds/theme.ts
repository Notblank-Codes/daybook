// Theme preference per device: 'system' follows the OS, otherwise <html data-theme> overrides it.
export type ThemePref = 'system' | 'paper' | 'night';
const KEY = 'daybook.theme';

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'paper' || v === 'night' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(pref: ThemePref = getThemePref()) {
  const root = document.documentElement;
  if (pref === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', pref);
  // Keep the browser chrome (status bar, address bar) in step with the page background.
  const bg = getComputedStyle(root).getPropertyValue('--ds-bg').trim();
  if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    /* private mode: still applies for this session */
  }
  applyTheme(pref);
}
