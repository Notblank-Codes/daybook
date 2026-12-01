// Push reminders when Daybook is closed. The device subscribes with the server's public key and
// the subscription is saved to Supabase (push_subscriptions, own rows only). A scheduled Edge
// Function sends each reminder when it comes due. Needs sync to be signed in.
import { supabase } from './supabase';

export type PushState = 'unsupported' | 'needs-install' | 'signed-out' | 'off' | 'on' | 'blocked';

/** VAPID keys come as URL-safe base64; pushManager wants bytes. */
export function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(s);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** The row saved for this device. */
export function subscriptionRow(sub: PushSubscriptionJSON, tz: string, ua: string) {
  if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error('This browser gave an incomplete push subscription');
  return { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, tz, device: deviceName(ua) };
}

export function deviceName(ua: string): string {
  if (/iPhone|iPad/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac';
  return 'Browser';
}

const isIos = () => /iPhone|iPad/.test(navigator.userAgent);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

async function registration() {
  return navigator.serviceWorker?.getRegistration();
}

export async function pushState(): Promise<PushState> {
  if (isIos() && !standalone()) return 'needs-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (!supabase || !(await supabase.auth.getSession()).data.session) return 'signed-out';
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

export async function enablePush(): Promise<PushState> {
  if (!supabase) return 'signed-out';
  if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
  const reg = await navigator.serviceWorker.ready;
  const { data, error } = await supabase.functions.invoke<{ publicKey: string }>('send-reminders', { method: 'GET' });
  if (error || !data?.publicKey) throw new Error("Couldn't reach the reminder server. Try again in a minute.");
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with another key can't be used; replace it.
  if (sub && sub.options.applicationServerKey) {
    const have = new Uint8Array(sub.options.applicationServerKey);
    const want = keyBytes(data.publicKey);
    if (have.length !== want.length || have.some((b, i) => b !== want[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(data.publicKey) });
  const row = subscriptionRow(sub.toJSON(), Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.userAgent);
  const { error: e2 } = await supabase.from('push_subscriptions').upsert(row, { onConflict: 'endpoint' });
  if (e2) throw new Error("Couldn't save this device for reminders: " + e2.message);
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub) {
    await supabase?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  return 'off';
}
