# Daybook: working notes for Claude

`BRIEF.md` is the product spec. Never edit it unless Delodun asks.

## Current milestone
**v2** (brief posted 2026-12-01): P0, restyle and P1 (incl. push reminders) live. Next: P2. M2 sync is live (Delodun signed in, sign-ups off).
- Supabase project `daybook` (ref `jhmypzsatzovzvonppef`), schema in `supabase/migrations/`. Auth: email + password, "Confirm email" off (the free tier's email OTP template can't be edited without custom SMTP, and magic links open in Safari, outside the iPhone home screen app). Turn "Allow new users to sign up" off once Delodun's account exists.
- PowerSync Cloud free instance (EU), Supabase Auth as client auth, Sync Streams from `powersync/sync-rules.yaml`.
Next: Mac app via Tauri, reminders.

## v2 audit (2026-12-01, Step 0 of the v2 brief)
Method: production build of `main` (88d0649) driven with Playwright at 390x844 (dark) and 1280x800 (light), every flow: capture of each type, focus, complete, uncomplete, edit, delete, plans, journal, settings. Screenshots in the v2 thread.

Delodun's P0 findings, checked:
1. Journal header collapse: **confirmed.** On Journal the capture bar is not rendered, so only the menu button remains (x=16 on phone). Header height stays 71 px but the structure changes.
2. Layout shift after capture: **confirmed.** The "Saved as" chip row pushes `main` down 37 px, then pulls it back up after 6 s.
3. Empty state: **confirmed by code.** `nothingYet` ignores Coming up and Someday, so a Today with only future items shows "Type anything above". The syntax hint never goes away.
4. Done items can't be opened: **confirmed.** Done today rows have no `onOpen`. In-cart Buy rows and plan steps have none either.
5. No undo on Delete, Let it go, Complete: **confirmed.** Only the capture chip has Undo.
6. Coming up re-collapses: **confirmed.** Plain `useState`, reset on every tab switch.
7. Low contrast: **confirmed.**
   - The empty star is 1.2:1 (dark) and 1.3:1 (light).
   - Secondary text in light is 4.05:1. This fails AA.
   - Mood emojis render at 45% opacity and greyscale.
8. Cryptic sync status: **confirmed.** The bare 8 px dot has 4 states, none with text. There is no pending count and no error state.
9. Thin Buy editor: **confirmed.** It edits name and price only. The Buy total adds `price_minor` without quantity, so per-unit and total prices are mixed.
10. Tap targets under 44 px:
    - **confirmed:** the chips (29 px tall), the "N on your Buy list" link (19 px), the Coming up toggle (37 px), the Waiting room buttons, "Make next" and "Delete plan" (16 px tall).
    - **Not an issue:** the star and checkbox are 48-52 px.
11. Delete plan: **confirmed.** It is a 69x16 px red link 10 px under the step input. It works with no undo.

Also found:
- A. The "✓ Saved as" label is squeezed to zero width on phone, and "Undo" is clipped at the right edge, so only bare chips show.
- B. Plan steps can't be opened, so they can't be renamed, dated or deleted. The plan title and date can't be edited.
- C. Journal entries can't be edited or deleted. Tapping the mood cycles it, which is undiscoverable and easy to hit by accident.
- D. Sheets can't be closed with Escape and don't trap focus. There are no visible focus rings on Mac.
- E. The Mac layout is a 640 px phone column with empty space on both sides, and the tab bar stretches the full width.
- F. Section order is Done today, then Coming up. The brief wants Coming up first.
- G. The Buy sheet "Price ₦" label wraps on phone.
- H. There is no theme override. Dark mode only follows the system.
- I. `orientation: portrait` in the manifest locks rotation, which is wrong for iPad and Mac windows.
- J. The capture preview line appears under the input while typing. It is the same height as the chip row, so it shifts the layout as well.
- K. Someday items can't be focused from their row, and Waiting room rows can't be opened.

## Design system (v2, `web/src/ds/`)
- Tokens live in `ds/tokens.css` (`--ds-*`). Night and Paper themes follow the system by default, with `data-theme` on `<html>` to override.
- `ds/contrast.test.ts` checks every text/background and icon/background pair for WCAG AA in both themes.
- Fonts (self-hosted, OFL, via `@fontsource-variable`): Newsreader (serif: titles, greetings, plans, journal) and Inter (sans: UI, with tabular numerals for money).
- Icons: Lucide (ISC). The needed icons are vendored as SVG paths in `ds/icons.tsx`, at 1.75 stroke on a 24 grid. No icon package.
- The hidden `/styleguide` route renders every token and component. It is lazy-loaded, so the main app bundle doesn't grow.

## Hard constraints
- **$0 running cost.** Delodun will not pay for anything (no Apple Developer fee, no paid plans). Every service must stay on a free tier.
- Devices: iPhone 13, Samsung S22, MacBook (Apple Silicon M5). Prices in Naira (₦).

## Decisions and why (approved M0 note: https://claude.ai/artifact/6B1oHUEWQKtZaXigTmeen2)
- **Web app (PWA) instead of Expo/React Native.** A free iPhone install is only possible as a home screen web app, and one runtime everywhere is easiest to maintain. Capacitor can wrap the same code as a native iPhone app later if Delodun ever pays Apple.
- **React + TypeScript + Vite**, `vite-plugin-pwa` for offline caching and install.
- **PowerSync web SDK** is the local SQLite database from day one. M1 never calls `db.connect()`, so all writes sit in PowerSync's upload queue and upload automatically once sync is switched on in M2. No migration needed.
- **Conflict rule:** per field, last write to reach the server wins (PowerSync sends only changed columns). Soft deletes via `deleted_at`; never hard-delete.
- **Dates:** `due_on` is a local calendar date `YYYY-MM-DD`; `remind_at` is an ISO timestamp, set only when a time was given. (The brief's `due_at` was split this way so "today" never shifts with time zones.)
- **Focus:** `items.focused_on = <date>` marks a focus pick for that day; soft cap 5 with a nudge.
- **Waiting room** (overdue > 2 days) already exists in M1 on Today with one-tap Today / Next week / Someday / Let go. The morning ritual around it is M4.
- **Contextual capture:** on the Buy and Plans tabs, unprefixed text goes to that list. Prefixes (`b`, `j`, `p`, `d`) always win.
- **Hosting:** Cloudflare Pages (free), build from this repo. GitHub Pages is not free for private repos.
- **Mac (M2-M3):** unsigned Tauri wrapper with menu bar + global hotkey; Tauri updater via GitHub Releases. One-time "Open Anyway" in System Settings.
- **iPhone quick capture/share (M3):** Apple Shortcut posting to a Supabase Edge Function (needs internet). Android uses the manifest `share_target` and `shortcuts` (already in M1).

## Layout
```
web/src/core/      pure logic + tests (parse.ts, dates.ts)
web/src/data/      schema.ts, db.ts, actions.ts (all writes), queries.ts, export.ts
web/src/screens/   Today, Buy, Plans, Journal, Settings
web/src/ui/        Capture, ItemRow, ItemSheet, feedback
web/public/        icons
```

## Commands (run in `web/`)
- `npm install`
- `npm run dev` (local dev server)
- `npm test` (Vitest: parsing, dates, buy maths, Today rules, undo, migrations, design-token contrast)
- `npm run build` then `npx vite preview` (production build with service worker)

Live app: https://daybook-7m2.pages.dev (Cloudflare Pages project `daybook`, auto-deploys on every push to `main`). Settings: root directory `web`, build command `npm run build`, output directory `dist`. The Cloudflare GitHub app has access to this repo only.

## Environment variables
Set in Cloudflare Pages (Settings, Variables and secrets, type Text, used at build time): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_POWERSYNC_URL`. Without all three the app runs local-only. Changing them needs a redeploy. The Supabase service role key never goes in the app or repo.

## Free-tier limits (Delodun pays nothing; check these each session)
| Service | Limit that matters | Where Daybook is (2026-12-01) |
|---|---|---|
| Cloudflare Pages | 500 builds/month; static requests and bandwidth unmetered | about 8 builds so far |
| Supabase Free | 500 MB database; project **pauses after 7 days with no activity** (restore from the dashboard, data is kept) | a few KB; daily use keeps it awake. Fallback: the app works fully offline while paused |
| PowerSync Cloud Free | read the current quota on the instance's Usage page before relying on a number | one user, tiny |
| Fonts and icons | Inter and Newsreader (OFL 1.1), Lucide (ISC), all self-hosted | $0 |

## v2 status
- Step 0 (audit, design system, `/styleguide`) approved 2026-12-01, including the two `@fontsource-variable` font packages.
- **P0 release** on branch `v2-p0` (preview https://v2-p0.daybook-7m2.pages.dev).
  - All 11 P0 items are fixed, plus audit items A, B, D, F, G, H, I, J and K. C (edit journal entries) is in P1.6.
  - Verified with a Playwright script: 23 checks, phone and Mac, both themes.
  - Approved and merged to `main` 2026-12-01 01:37 PT (live).
- `supabase/migrations/20261201100000_buy_fields.sql` is **already applied** to the live Supabase project (2026-12-01), so `v2-p0` can merge safely. Rule for later: apply server column additions **before** deploying a client that writes them. Otherwise uploads fail with 42703 and retry forever.
- Preview deployments have no sync variables (they are set for Production only). Previews run local-only, on their own origin, so they never touch real data.
- Undo: `data/undo.ts` `withUndo(table, id, msg, change)` snapshots the row and writes back only the changed columns. A single toast shows for 5 s (`ui/UndoToast.tsx`).
- Migrations: `data/migrations.ts`.
  - Before any version bump it writes a JSON backup to IndexedDB `daybook-backups` (last 3 kept). Settings offers to download them.
  - v2 adds `items.unit` and `items.price_basis`. NULL basis means total.

- **Restyle** on branch `v2-restyle` (preview https://v2-restyle.daybook-7m2.pages.dev).
  - Fonts and tokens are used on every screen. 900 px and up gets a sidebar; 1240 px and up adds a Today side panel (Buy, today's line, next plan step).
  - Today: greeting, day summary, focus ring and a celebration when focus is done. Check-off settles after ~1 s with an animated strike.
  - The P0 Playwright checks pass in all 4 theme × size combinations.
  - Approved and merged to `main` 2026-12-01 03:03 PT (live).

- **P1** on branch `v2-p1` (preview https://v2-p1.daybook-7m2.pages.dev), one commit per feature. Approved and merged to `main` 2026-12-01 ~06:00 PT (live). All four SQL files applied live, `send-reminders` deployed with Verify JWT off, cron verified (200 responses). Auth Site URL = https://daybook-7m2.pages.dev, redirect https://daybook-7m2.pages.dev/** (was localhost:3000).
  - Done: P1.1 item editor, P1.2 swipes and shortcuts, P1.3 search, P1.4 Buy store mode, P1.5 plan detail, P1.6 journal history, P1.7 habit loop, P1.8 part 1 (in-app reminder banner and alerts while open), P1.9 auth (reset, show password).
  - P1.8 part 2 (push when closed), approved 2026-12-01 ("make the best pick and ship"):
    - `supabase/functions/send-reminders/index.ts` (Deno, `npm:web-push@3.6.7`, deploy with **Verify JWT off**). GET returns the VAPID public key; POST sends due reminders. It makes its own VAPID pair on first use and keeps it in `push_keys` (RLS, no policies), so nobody pastes a secret.
    - `20261201400000_push.sql`: `push_subscriptions` (own rows), `push_sent` (send-once claims), `push_keys`, `claim_due_reminders()` (reminders due in the last 15 min, claimed atomically; service role only).
    - `20261201410000_push_cron.sql`: pg_cron + pg_net call the function every minute (also keeps Supabase awake). Apply only after the function is deployed.
    - Client: `data/push.ts`, Settings toggle in `ui/Reminders.tsx` (`PushToggle`), `public/push-sw.js` imported into the generated SW (`workbox.importScripts`). Tapping a reminder opens the item (`/?item=<id>` or a SW message). iPhone needs the Home Screen app (iOS 16.4+).
    - Headless Chromium denies notifications; test with `chromium.launch({ channel: 'chromium' })` and CDP `ServiceWorker.deliverPushMessage` (`/tmp/claude-0/p8push.cjs`).
  - Habit loop: streak/activity derived from row timestamps (`ui/useHabits.ts`); ritual times, handled state, recap seen and reminder dismissals are per device in localStorage (`daybook.ui.*`).
  - Password reset uses Supabase's built-in email (rate limited, a few per hour). Check Auth > URL Configuration allows https://daybook-7m2.pages.dev before production.
  - (Done 2026-12-01) Order used for the live rollout: apply `20261201200000_remind_before.sql`, `20261201300000_step_position.sql` and `20261201400000_push.sql` in the live SQL editor; deploy the `send-reminders` function (Verify JWT off); then apply `20261201410000_push_cron.sql`. Local schema is v4.
  - Repeat rules: `core/recur.ts` (RRULE subset in `recurrence_rule`). Completing a repeating item creates the next copy (`completeItem`). Repeating Buy items wait in "Coming back" until their date.
  - `remind_before`: minutes before `remind_at`; NULL = at the time, -1 = off. Banner/alerts in-app, push when closed.
  - Dated or focused plan steps show on Today. Step order: `items.position` 1..n.
  - Buy "Clear checked" is per device (localStorage `daybook.ui.buy.clearedAt`).
  - Playwright check scripts live outside the repo (`/tmp/claude-0/p1e.cjs` … `p6j.cjs`); re-create from the thread if lost.

## Open sign-ups + Claude connector (2026-12-05, branch `claude/project-thread-ksceg3`)
- Anyone can create an account: Settings > Sync > "New here? Create an account" (`createAccount` in `data/sync.ts`). Needs Supabase Auth "Allow new users to sign up" ON. "Confirm email" stays OFF (the free built-in mailer allows only a few emails an hour).
- Data separation: RLS (`own items/plans/journal`) + `stamp_owner` trigger + sync streams filtered by `auth.user_id()`. Verified with two users against a local Supabase stack: no reads, no writes, forged `user_id` is overwritten.
- A device that last synced with a different account wipes its local copy before connecting (`clearIfOtherAccount`, localStorage `daybook.syncUser`). Local-only data on a never-synced device is kept and uploads into the first account.
- Claude connector = remote MCP server `supabase/functions/mcp/index.ts` (Deno; `npm:@modelcontextprotocol/server@2.4.0`, `npm:zod@4.6.7`, supabase-js). Deploy with **Verify JWT off**. URL: `https://jhmypzsatzovzvonppef.supabase.co/functions/v1/mcp`.
  - Sign-in is Supabase Auth's OAuth 2.1 server (free, beta): Authentication > OAuth Server ON, Authorization Path `/oauth/consent`, dynamic client registration ON. The consent page is `web/src/ui/OAuthConsent.tsx` (lazy route in `main.tsx`).
  - The function uses the caller's own token with the public key, so RLS does all access control. No service key.
  - Tools: add_todo, add_to_buy, add_plan, add_plan_step, add_journal_entry, complete_todo (refuses repeating items), list_todos, list_buy, list_plans, read_journal. "Today" uses the `timezone` argument, else the user's latest `push_subscriptions.tz`, else UTC.
  - Settings shows "Use with Claude" with the address to paste.
  - Test: local stack (`npx supabase start` with oauth_server on; run the function with local `deno run -A` since the edge container doesn't trust the egress proxy CA), web build pointed at it, then `/tmp/claude-0/flow.cjs` (25 checks). Re-create from the thread if lost.

## Fixes from Delodun's in-app list (2026-12-18)
- Journal: long entries fold to 4 lines on the list (3 on On this day and the Today side panel) with "Read all"; the write box grows with the text up to 60% of the screen. On touch screens Return makes a new line; on a Mac keyboard Return saves.
- Repeats (`core/recur.ts`): added Every year, and a set period ("Ends": after 1 week/2 weeks/1 month/3 months or on a date) stored as `START=`/`UNTIL=` in `recurrence_rule` (no schema change). Rows show "Day 5 of 30". No copy is made after the last day.
- Series: open copies carry `SERIES=<first id>`; done copies keep only `SERIES=<id>` (no FREQ, so not repeating). The item editor shows a check-off grid (`CheckOffs` in `ui/ItemSheet.tsx`); tapping a day calls `markDay`. Done rows from before series ids are matched by title.
- `supabase/functions/mcp` treats only rules with `FREQ=` as repeating; takes effect on the next deploy of that function.
- Check script: `/tmp/claude-0/fix1218.cjs` (58 checks). Re-create from the thread if lost.

## Installed app updates itself (2026-12-18)
- Browsers only look for a new service worker on page load, and home screen apps are mostly resumed from memory, so they stayed on old versions. `data/update.ts` (`startUpdates`) also calls `registration.update()` when the app comes back on screen, on focus/pageshow/online, and every 30 min (throttled to once a minute).
- Still `registerType: 'autoUpdate'` (skipWaiting), but `onNeedReload` waits while text is typed or a modal sheet is open, then reloads and shows "Daybook is up to date". Settings has "App version" with "Check for updates".
- `public/_headers` sets no-cache on sw.js, the manifest and the page; `/assets/*` immutable.
- Devices still on an older build pick this up after one full close and reopen of the app.
- Check script: `/tmp/claude-0/autoupdate.cjs` (old build → new → next, 7 checks; serve `/tmp/ua/live` symlink on :8765).

## Known issues / next up
- Capture reads `₦45k`, `n45k`, `@45k`, and on Buy lines also a bare `45k`. A bare `45000` stays in the title (could be a quantity).
- iPhone: no vibration (Safari has no vibration API); animation carries the feedback.
- Recurring Buy items, Buy grouping, journal photos, On this day, streaks, recap: later milestones.
- The first install downloads ~4.4 MB (mostly SQLite WASM), once.
