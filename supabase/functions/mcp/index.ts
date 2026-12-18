// Daybook connector for Claude (a remote MCP server). Deployed with "Verify JWT" OFF:
// it checks tokens itself, so the unauthenticated discovery requests can get through.
//
// How sign-in works: Claude finds Supabase Auth's OAuth 2.1 server through
// /mcp/.well-known/oauth-protected-resource, registers itself, and sends the person to
// Daybook's /oauth/consent page to sign in and allow it. Every request then carries that
// person's Supabase access token. We pass it straight to the database, so Row Level
// Security (the same rules the app syncs through) decides what can be read or written:
// one person can never reach another person's rows. No service key is used here.
//
// Writes land in Postgres; PowerSync streams them into the app on every device.
import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@2.4.0';
import { z } from 'npm:zod@4.6.7';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
// The public key (anon / publishable): only works together with the person's token and RLS.
const PUBLIC_KEY = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!;
const AUTH_SERVER = `${SUPABASE_URL}/auth/v1`;
const APP_URL = 'https://daybook-7m2.pages.dev';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id',
  'Access-Control-Expose-Headers': 'www-authenticate, mcp-session-id',
};

/** The public URL of this function, exactly as it is given to Claude. */
const RESOURCE = Deno.env.get('MCP_RESOURCE_URL') || `${SUPABASE_URL}/functions/v1/mcp`;
const resourceUrl = (_req: Request) => RESOURCE;

function protectedResourceMetadata(req: Request) {
  return Response.json(
    {
      resource: resourceUrl(req),
      authorization_servers: [AUTH_SERVER],
      bearer_methods_supported: ['header'],
      resource_name: 'Daybook',
      resource_documentation: APP_URL,
    },
    { headers: cors },
  );
}

function unauthorized(req: Request, why: string) {
  const meta = `${resourceUrl(req)}/.well-known/oauth-protected-resource`;
  return new Response(JSON.stringify({ error: 'unauthorized', error_description: why }), {
    status: 401,
    headers: {
      ...cors,
      'Content-Type': 'application/json',
      'WWW-Authenticate': `Bearer resource_metadata="${meta}", error="invalid_token", error_description="${why}"`,
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const path = new URL(req.url).pathname;
  if (path.endsWith('/.well-known/oauth-protected-resource') || path.endsWith('/oauth-protected-resource')) {
    return protectedResourceMetadata(req);
  }

  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return unauthorized(req, 'Sign in to Daybook to use this connector');

  const db = createClient(SUPABASE_URL, PUBLIC_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Asks Supabase Auth, so it works with either kind of signing key and rejects
  // expired or revoked tokens.
  const { data: who, error } = await db.auth.getUser(token);
  if (error || !who.user) return unauthorized(req, 'Your Daybook sign-in has expired');

  const handler = createMcpHandler(() => daybookServer(db, who.user.id));
  const res = await handler.fetch(req);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
});

// ---------------------------------------------------------------------------------------
// Tools

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const TZ = z
  .string()
  .optional()
  .describe("The person's IANA time zone, e.g. Africa/Lagos. Used to work out 'today'. Defaults to the zone their Daybook app last reported.");

const ok = (text: string, data?: unknown) => ({
  content: [{ type: 'text' as const, text: data === undefined ? text : `${text}\n\n${JSON.stringify(data, null, 1)}` }],
});
const fail = (text: string) => ({ content: [{ type: 'text' as const, text }], isError: true });

function localDate(tz: string, at = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

function addDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const naira = (minor: number | null) => (minor == null ? null : `₦${(minor / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`);

export function daybookServer(db: SupabaseClient, userId: string) {
  const server = new McpServer({ name: 'daybook', version: '1.0.0' });
  const now = () => new Date().toISOString();
  const id = () => crypto.randomUUID();

  let zone: string | undefined;
  async function today(tz?: string) {
    if (tz) return localDate(tz);
    if (zone === undefined) {
      const { data } = await db.from('push_subscriptions').select('tz').not('tz', 'is', null).order('created_at', { ascending: false }).limit(1);
      zone = data?.[0]?.tz ?? 'UTC';
    }
    return localDate(zone!);
  }

  async function insert(table: string, row: Record<string, unknown>) {
    const ts = now();
    const { data, error } = await db
      .from(table)
      .insert({ id: id(), created_at: ts, updated_at: ts, user_id: userId, ...row })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const itemOut = (r: Record<string, any>) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    due_on: r.due_on ?? undefined,
    remind_at: r.remind_at ?? undefined,
    focus_today: r.focused_on ? true : undefined,
    // Done copies of a repeating to-do keep only `SERIES=<id>`; only a rule with FREQ repeats.
    repeats: /FREQ=/i.test(r.recurrence_rule ?? '') ? r.recurrence_rule : undefined,
    notes: r.notes ?? undefined,
  });

  // ---- Write -------------------------------------------------------------------------

  server.registerTool(
    'add_todo',
    {
      title: 'Add a to-do',
      description:
        "Add a to-do to the person's Daybook. Leave due_on empty for an undated to-do. Give remind_at only when the person named a time.",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(300),
        due_on: DATE.optional().describe('Day it is due, YYYY-MM-DD in the person’s local time'),
        remind_at: z.string().datetime({ offset: true }).optional().describe('Exact reminder time, ISO 8601 with offset'),
        notes: z.string().max(5000).optional(),
        timezone: TZ,
      }),
    },
    async ({ title, due_on, remind_at, notes, timezone }) => {
      await today(timezone);
      const tz = timezone ?? zone!;
      const due = due_on ?? (remind_at ? localDate(tz!, new Date(remind_at)) : null);
      const row = await insert('items', { type: 'do', title, status: 'open', due_on: due, remind_at: remind_at ?? null, notes: notes ?? null });
      return ok(`Added to-do "${title}"${due ? ` for ${due}` : ''}.`, itemOut(row));
    },
  );

  server.registerTool(
    'add_to_buy',
    {
      title: 'Add to the Buy list',
      description: "Add something to the person's Buy (shopping) list. Prices are in Naira (₦).",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(300).describe('What to buy, e.g. "Rice"'),
        quantity: z.number().positive().optional().describe('How many, e.g. 2'),
        unit: z.string().max(40).optional().describe('e.g. bags, kg, packs'),
        price_naira: z.number().nonnegative().optional().describe('Price in Naira'),
        price_is_per_unit: z.boolean().optional().describe('True if price_naira is for one unit, false or empty if it is the total'),
        group: z.string().max(60).optional().describe('Aisle or store section, e.g. "Market"'),
      }),
    },
    async ({ title, quantity, unit, price_naira, price_is_per_unit, group }) => {
      const priceMinor = price_naira == null ? null : Math.round(price_naira * 100);
      const row = await insert('items', {
        type: 'buy',
        title,
        status: 'open',
        quantity: quantity == null ? null : String(quantity),
        unit: unit ?? null,
        price_minor: priceMinor,
        currency: priceMinor == null ? null : 'NGN',
        price_basis: priceMinor == null ? null : price_is_per_unit ? 'unit' : 'total',
        list_group: group ?? null,
      });
      return ok(`Added "${title}" to the Buy list.`, { id: row.id, title, quantity, unit, price: naira(priceMinor) });
    },
  );

  server.registerTool(
    'add_plan',
    {
      title: 'Start a plan',
      description: 'Create a plan (a goal with ordered steps). The first step becomes the next step.',
      inputSchema: z.object({
        title: z.string().trim().min(1).max(300),
        target_date: DATE.optional(),
        notes: z.string().max(5000).optional(),
        steps: z.array(z.string().trim().min(1).max(300)).max(30).optional().describe('Steps in order'),
      }),
    },
    async ({ title, target_date, notes, steps }) => {
      const plan = await insert('plans', { title, target_date: target_date ?? null, notes: notes ?? null });
      const made = [];
      for (const [i, s] of (steps ?? []).entries()) {
        made.push(await insert('items', { type: 'plan_step', title: s, status: 'open', plan_id: plan.id, position: i + 1 }));
      }
      if (made.length) {
        await db.from('plans').update({ next_step_item_id: made[0].id, updated_at: now() }).eq('id', plan.id);
      }
      return ok(`Started plan "${title}" with ${made.length} step${made.length === 1 ? '' : 's'}.`, {
        id: plan.id,
        title,
        target_date,
        steps: made.map((s) => ({ id: s.id, title: s.title })),
      });
    },
  );

  server.registerTool(
    'add_plan_step',
    {
      title: 'Add a step to a plan',
      description: 'Add a step to the end of an existing plan. Find the plan id with list_plans.',
      inputSchema: z.object({
        plan_id: z.string().uuid(),
        title: z.string().trim().min(1).max(300),
        due_on: DATE.optional(),
      }),
    },
    async ({ plan_id, title, due_on }) => {
      const { data: plan } = await db.from('plans').select('id, title, next_step_item_id').eq('id', plan_id).is('deleted_at', null).maybeSingle();
      if (!plan) return fail('No plan with that id. Use list_plans to find it.');
      const { data: last } = await db
        .from('items')
        .select('position')
        .eq('plan_id', plan_id)
        .is('deleted_at', null)
        .order('position', { ascending: false, nullsFirst: false })
        .limit(1);
      const { count } = await db.from('items').select('id', { count: 'exact', head: true }).eq('plan_id', plan_id).is('deleted_at', null);
      const position = Math.max(last?.[0]?.position ?? 0, count ?? 0) + 1;
      const step = await insert('items', { type: 'plan_step', title, status: 'open', plan_id, position, due_on: due_on ?? null });
      if (!plan.next_step_item_id) await db.from('plans').update({ next_step_item_id: step.id, updated_at: now() }).eq('id', plan_id);
      return ok(`Added "${title}" to "${plan.title}".`, { id: step.id });
    },
  );

  server.registerTool(
    'add_journal_entry',
    {
      title: 'Write in the journal',
      description:
        "Add a journal entry in the person's own words. Don't rewrite or summarise what they said unless they ask. Mood is optional: 1 Rough, 2 Meh, 3 Okay, 4 Good, 5 Great.",
      inputSchema: z.object({
        text: z.string().trim().min(1).max(20000),
        mood: z.number().int().min(1).max(5).optional(),
        date: DATE.optional().describe('Defaults to today in the person’s time zone'),
        timezone: TZ,
      }),
    },
    async ({ text, mood, date, timezone }) => {
      const entry_date = date ?? (await today(timezone));
      const row = await insert('journal_entries', { entry_date, text, mood: mood ?? null });
      return ok(`Saved to the journal for ${entry_date}.`, { id: row.id });
    },
  );

  server.registerTool(
    'complete_todo',
    {
      title: 'Tick off a to-do or Buy item',
      description: 'Mark a to-do, Buy item or plan step as done. Find the id with list_todos, list_buy or list_plans.',
      inputSchema: z.object({ id: z.string().uuid() }),
      annotations: { idempotentHint: true },
    },
    async ({ id: itemId }) => {
      const { data: item } = await db.from('items').select('id, title, status, recurrence_rule').eq('id', itemId).is('deleted_at', null).maybeSingle();
      if (!item) return fail('No item with that id.');
      if (/FREQ=/i.test(item.recurrence_rule ?? '') && item.status !== 'done') return fail(`"${item.title}" repeats. Tick it off in the Daybook app so the next one is made.`);
      if (item.status === 'done') return ok(`"${item.title}" was already done.`);
      const ts = now();
      const { error } = await db.from('items').update({ status: 'done', completed_at: ts, updated_at: ts }).eq('id', itemId);
      if (error) return fail(error.message);
      return ok(`Ticked off "${item.title}".`);
    },
  );

  // ---- Read --------------------------------------------------------------------------

  const readOnly = { readOnlyHint: true };

  server.registerTool(
    'list_todos',
    {
      title: 'List to-dos',
      description:
        'List to-dos. "today" = due today, overdue or picked for focus today. "upcoming" = due in the next 14 days. "undated", "someday", "done_recent" (last 7 days) and "all_open" also work.',
      inputSchema: z.object({
        view: z.enum(['today', 'upcoming', 'undated', 'someday', 'done_recent', 'all_open']).default('today'),
        timezone: TZ,
      }),
      annotations: readOnly,
    },
    async ({ view, timezone }) => {
      const t = await today(timezone);
      let q = db.from('items').select('*').eq('type', 'do').is('deleted_at', null);
      if (view === 'today') q = q.eq('status', 'open').or(`due_on.lte.${t},focused_on.eq.${t}`);
      if (view === 'upcoming') q = q.eq('status', 'open').gt('due_on', t).lte('due_on', addDays(t, 14));
      if (view === 'undated') q = q.eq('status', 'open').is('due_on', null);
      if (view === 'someday') q = q.eq('status', 'someday');
      if (view === 'all_open') q = q.eq('status', 'open');
      if (view === 'done_recent') q = q.eq('status', 'done').gte('completed_at', addDays(t, -7));
      const { data, error } = await q.order('due_on', { ascending: true, nullsFirst: false }).order('created_at').limit(200);
      if (error) return fail(error.message);
      return ok(`${data.length} to-do${data.length === 1 ? '' : 's'} (${view}, today is ${t}).`, data.map(itemOut));
    },
  );

  server.registerTool(
    'list_buy',
    {
      title: 'Show the Buy list',
      description: 'Show what is still to buy, with quantities, prices (₦) and a total.',
      inputSchema: z.object({}),
      annotations: readOnly,
    },
    async () => {
      const { data, error } = await db.from('items').select('*').eq('type', 'buy').eq('status', 'open').is('deleted_at', null).order('list_group').order('created_at').limit(300);
      if (error) return fail(error.message);
      let total = 0;
      const rows = data.map((r) => {
        const qty = Number.parseFloat(r.quantity ?? '') || 1;
        const line = r.price_minor == null ? null : r.price_basis === 'unit' ? r.price_minor * qty : r.price_minor;
        total += line ?? 0;
        return { id: r.id, title: r.title, quantity: r.quantity ?? undefined, unit: r.unit ?? undefined, group: r.list_group ?? undefined, price: naira(line) ?? undefined };
      });
      return ok(`${rows.length} thing${rows.length === 1 ? '' : 's'} to buy, about ${naira(total) ?? '₦0'} where prices are known.`, rows);
    },
  );

  server.registerTool(
    'list_plans',
    {
      title: 'List plans',
      description: 'List active plans with their steps in order and which step is next.',
      inputSchema: z.object({ include_done_steps: z.boolean().default(false) }),
      annotations: readOnly,
    },
    async ({ include_done_steps }) => {
      const { data: plans, error } = await db.from('plans').select('*').is('deleted_at', null).is('archived_at', null).order('created_at').limit(50);
      if (error) return fail(error.message);
      const ids = plans.map((p) => p.id);
      let steps: Record<string, any>[] = [];
      if (ids.length) {
        let q = db.from('items').select('*').in('plan_id', ids).is('deleted_at', null);
        if (!include_done_steps) q = q.eq('status', 'open');
        const r = await q.order('position', { ascending: true, nullsFirst: false }).order('created_at');
        steps = r.data ?? [];
      }
      const out = plans.map((p) => ({
        id: p.id,
        title: p.title,
        target_date: p.target_date ?? undefined,
        notes: p.notes ?? undefined,
        steps: steps.filter((s) => s.plan_id === p.id).map((s) => ({ ...itemOut(s), next: s.id === p.next_step_item_id || undefined })),
      }));
      return ok(`${out.length} active plan${out.length === 1 ? '' : 's'}.`, out);
    },
  );

  server.registerTool(
    'read_journal',
    {
      title: 'Read the journal',
      description: 'Read recent journal entries, newest first. Optionally search for words or limit to a date range.',
      inputSchema: z.object({
        from: DATE.optional(),
        to: DATE.optional(),
        search: z.string().max(100).optional(),
        limit: z.number().int().min(1).max(100).default(20),
      }),
      annotations: readOnly,
    },
    async ({ from, to, search, limit }) => {
      let q = db.from('journal_entries').select('id, entry_date, text, mood').is('deleted_at', null);
      if (from) q = q.gte('entry_date', from);
      if (to) q = q.lte('entry_date', to);
      if (search) q = q.ilike('text', `%${search.replace(/[%_\\]/g, (c) => '\\' + c)}%`);
      const { data, error } = await q.order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(limit);
      if (error) return fail(error.message);
      const moods = ['Rough', 'Meh', 'Okay', 'Good', 'Great'];
      return ok(
        `${data.length} entr${data.length === 1 ? 'y' : 'ies'}.`,
        data.map((e) => ({ ...e, mood: e.mood ? moods[e.mood - 1] : undefined })),
      );
    },
  );

  return server;
}
