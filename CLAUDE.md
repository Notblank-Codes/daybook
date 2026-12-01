# Daybook: working notes for Claude

`BRIEF.md` is the product spec. Never edit it unless Delodun asks.

## Current milestone
**M2, sync** (in progress 2026-12-01). M1 (daily driver on the phones) is live.
- Supabase project `daybook` (ref `jhmypzsatzovzvonppef`), schema in `supabase/migrations/`. Auth: email + password, "Confirm email" off (the free tier's email OTP template can't be edited without custom SMTP, and magic links open in Safari, outside the iPhone home screen app). Turn "Allow new users to sign up" off once Delodun's account exists.
- PowerSync Cloud free instance (EU), Supabase Auth as client auth, Sync Streams from `powersync/sync-rules.yaml`.
Next: Mac app via Tauri, reminders.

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
- `npm test` (Vitest: capture parsing and dates)
- `npm run build` then `npx vite preview` (production build with service worker)

Live app: https://daybook-7m2.pages.dev (Cloudflare Pages project `daybook`, auto-deploys on every push to `main`). Settings: root directory `web`, build command `npm run build`, output directory `dist`. The Cloudflare GitHub app has access to this repo only.

## Environment variables
Set in Cloudflare Pages (Settings, Variables and secrets, type Text, used at build time): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_POWERSYNC_URL`. Without all three the app runs local-only. Changing them needs a redeploy. The Supabase service role key never goes in the app or repo.

## Known issues / next up
- iPhone: no vibration (Safari has no vibration API); animation carries the feedback.
- Reminders (`remind_at`) are stored but nothing notifies yet (M3, web push).
- Recurring Buy items, Buy grouping, journal photos, On this day, streaks, recap: later milestones.
- The first install downloads ~4.4 MB (mostly SQLite WASM), once.
