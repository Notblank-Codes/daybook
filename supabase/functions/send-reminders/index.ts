// Daybook push reminders. Deployed with "Verify JWT" OFF.
//   GET  -> { publicKey }   the VAPID public key the app subscribes with (made on first call)
//   POST -> sends every reminder that has come due and was not sent yet. pg_cron calls this
//           once a minute. Safe to call any number of times: claim_due_reminders() hands each
//           reminder out once, so a stranger calling it can only make due alerts arrive on time.
// The VAPID key pair lives in public.push_keys (RLS on, no policies: only this function's
// service role can read it), so no secret is ever pasted by hand.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

// The legacy service role key, or the newer secret key, whichever this project injects.
const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY');
if (!serverKey) console.error('No service role or secret key in the function environment');
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey!, {
  auth: { persistSession: false },
});

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function keys(): Promise<{ public_key: string; private_key: string }> {
  const { data } = await db.from('push_keys').select('public_key, private_key').eq('id', 1).maybeSingle();
  if (data) return data;
  const k = webpush.generateVAPIDKeys();
  // Two first calls at once: the second insert is ignored and both read back the winner.
  await db.from('push_keys').upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: 'id', ignoreDuplicates: true });
  const { data: saved, error } = await db.from('push_keys').select('public_key, private_key').eq('id', 1).single();
  if (error) throw error;
  return saved;
}

/** "Call mum · 9:30" in the user's own time, if we know their zone. */
export function body(r: { remind_at: string | null; tz: string | null }): string {
  if (!r.remind_at) return 'Reminder';
  const d = new Date(r.remind_at);
  if (isNaN(+d)) return 'Reminder';
  try {
    return d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', timeZone: r.tz ?? 'Africa/Lagos' });
  } catch {
    return d.toISOString().slice(11, 16) + ' UTC';
  }
}

async function sendDue() {
  const { data: due, error } = await db.rpc('claim_due_reminders');
  if (error) throw error;
  if (!due?.length) return { due: 0, sent: 0 };
  const k = await keys();
  webpush.setVapidDetails('https://daybook-7m2.pages.dev', k.public_key, k.private_key);
  const users = [...new Set(due.map((d: { user_id: string }) => d.user_id))];
  const { data: subs } = await db.from('push_subscriptions').select('endpoint, user_id, p256dh, auth, tz').in('user_id', users);
  let sent = 0;
  for (const r of due) {
    for (const s of (subs ?? []).filter((x) => x.user_id === r.user_id)) {
      const payload = JSON.stringify({ id: r.item_id, title: r.title || 'Reminder', body: body({ remind_at: r.remind_at, tz: s.tz }) });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: 'high', topic: r.item_id.replace(/-/g, '').slice(0, 32) });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // The phone or browser dropped this subscription: forget it.
        if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        else console.error('push failed', code, (e as Error).message);
      }
    }
  }
  return { due: due.length, sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method === 'GET') return json({ publicKey: (await keys()).public_key });
    if (req.method === 'POST') return json(await sendDue());
    return json({ error: 'method' }, 405);
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
