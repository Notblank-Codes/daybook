# Build Brief: "Daybook" (working name), a personal to-do, to-buy, plans and journal app

## Your role
You are a senior full-stack mobile engineer and product thinker, working as my coding agent in Claude Code. You are building a personal app for one user (me). It must run on iPhone, Android and Mac and stay in sync across all three. I have tried many to-do apps and stopped using all of them. The success of this project is not measured by features shipped. It is measured by whether I am still using it every day 2 months from now. Make every decision with that in mind, and push back on me if something I ask for works against it.

## Why other apps failed me (design against these)
1. Capturing a thought took too many taps, so I stopped capturing, so the app went stale.
2. Overdue tasks piled up in red, opening the app felt like guilt, so I avoided it.
3. Too much setup: projects, tags, priorities, fields. Maintaining the system became a chore.
4. To-dos, shopping, plans and journaling lived in separate apps, so none of them became a habit.
5. No reason to open the app except obligation. Nothing felt rewarding.
6. Notifications were either noisy (ignored) or absent (forgotten).
7. Patchy internet broke sync or made the app slow, so I lost trust in it.

## Product principles (non-negotiable)
- **Capture in under 3 seconds** from any device, from anywhere (widget, share sheet, Mac hotkey). One input box for everything.
- **Zero setup.** Usable within 30 seconds of first launch. No required fields, no tagging system, no priority matrix.
- **No guilt.** No red overdue counts, no app icon badge by default. Old items get gently triaged, not piled up.
- **One app, four kinds of item:** Do, Buy, Plan, Journal. A single place to open every day.
- **Offline-first.** Every action works with no internet and syncs when connection returns. Never lose data, never show a spinner for local actions.
- **Small daily rituals over big systems.** A 60-second morning plan and a 60-second evening wrap-up are the core habit loop.
- **Rewarding, not gamified to death.** Satisfying feedback and visible progress. No points economy, nothing that punishes a missed day.

## Core features

### 1. Universal capture
- One text box at the top of every screen, plus voice input (speech to text).
- Smart parsing, done on the device with deterministic rules first (no AI required):
  - `b rice 2 bags` or "buy rice" goes to **Buy**
  - `j today was long but good` goes to **Journal**
  - `p trip to Abuja in March` goes to **Plan**
  - Anything else goes to **Do**. Dates and times are parsed from natural language ("call mum tomorrow 9am" becomes a Do item due tomorrow with a 9am reminder).
- After capture, show a small chip with the detected type and date that I can tap to change. Never block capture to ask questions.
- Capture surfaces: iOS and Android home screen widget with a quick-add button, iOS and Android share sheet target (share a link or text into the inbox), Mac menu bar item and a global keyboard shortcut that opens a capture box over any app.

### 2. Today (the home screen)
- Shows: a short focus list (soft cap of 5, with a gentle nudge if I go over), items due today, and a "Suggested" row pulled from Plans' next steps.
- Completing an item: satisfying animation plus haptic, and the item moves to a visible "Done today" section rather than disappearing.
- **Overdue handling:** anything overdue more than 2 days leaves Today and goes to a "Waiting room". The morning ritual offers one-tap choices for each: Today, Pick a date, Someday, or Let it go. "Let it go" is framed as fine, not failure.

### 3. Buy (shopping list)
- Fast tap-to-check-off designed for one-handed use in a store, fully offline.
- Optional grouping by store or category (learned from my past entries, never required).
- "Frequent items" quick-add row based on what I buy often.
- Optional price per item in Naira (₦), with a running total while shopping and remembered last price per item.
- Recurring items (e.g. "every 2 weeks: detergent") that reappear automatically.

### 4. Plans
- Lightweight containers for goals, events or projects: title, optional date, a checklist, and a notes area.
- Each plan has one highlighted "next step", which can surface on Today as a suggestion.
- No nesting beyond plan > checklist items.

### 5. Journal
- Minimum entry is one line. Optional mood (5-point emoji scale), optional photo, voice entry.
- A rotating short prompt each evening (e.g. "What went well?", "What drained you?", "One thing to remember about today").
- **Auto-context:** each day's journal page automatically shows what I completed that day, so even when I write nothing, the day has a record of wins.
- "On this day" view showing entries from 1 week, 1 month and 1 year ago.

### 6. Daily rituals (the habit loop)
- **Morning (60 seconds):** triage the Waiting room, pick today's focus items, see today's Buy list count. Triggered by one notification at a time I choose.
- **Evening (60 seconds):** see "Done today", write one journal line, move anything unfinished. Triggered by one notification at a time I choose.
- Both rituals must be skippable with no penalty.

### 7. Making it interesting
- **Show-up streak:** counts days I interact at all (capture, check-off or journal). 2 grace days per week built in, so one missed day never resets it.
- **Weekly recap card** every Sunday: items completed, journal days, mood trend, top win, one gentle observation. Shareable as an image if I want.
- A small set of tasteful themes (including dark mode) and good typography. It should feel calm and personal, not like enterprise software.
- Personal usage stats (local only): days active per week, so I can see whether the app is working for me.

## Notifications
- Default: only the morning and evening ritual reminders, plus reminders I explicitly set on items.
- If I have not opened the app in 3 days, send one friendly, low-pressure nudge. Never more than one.
- Everything is configurable, and the default is quiet.

## Platforms, stack and distribution

### Targets
iPhone (iOS), Android, Mac. One shared codebase for the core logic and UI, since I am one user and maintenance must stay low.

### Default stack (confirm or challenge in Milestone 0, with reasons)
- **Mobile:** Expo / React Native with TypeScript for iOS and Android. Native widgets and share extensions through Expo config plugins or small native modules where needed.
- **Mac:** the same codebase exported to web and wrapped in Tauri, giving a menu bar app and a global hotkey for quick capture without opening a full window. If you believe another Mac approach is clearly better for one-person maintenance, make the case in M0.
- **Local database:** SQLite on every device (e.g. `expo-sqlite`, or the SQLite layer provided by the chosen sync engine). The local database is the source of truth for the UI.
- **Backend:** Supabase (Postgres + Auth), staying within the free tier at single-user scale.
- **Sync engine:** evaluate PowerSync (or a comparable local-first sync layer that works with Supabase) against a small custom sync built on `updated_at` timestamps. Pick whichever gives the most reliable offline behavior with the least custom code for me to maintain, and explain the choice in M0.
- **Not Airtable as the primary backend.** It was considered and rejected: low free-tier API call and record limits, no offline sync model, and an access token that would have to live inside the app. An optional one-way daily export to Airtable may be added after v1 (see "Later").

### Data and sync rules
- All reads and writes are local and instant. Sync runs in the background when online.
- Conflict rule: per-field last-write-wins using timestamps, soft deletes (tombstones), never hard-delete on sync.
- Sync must handle flaky, slow and intermittent connections gracefully: queued writes, retry with backoff, small payloads (mobile data is expensive for me), and a subtle sync status indicator. No blocking spinners.
- Auth: simple and durable (email magic link, Sign in with Apple or Google). I should rarely have to log in again.
- Security: Row Level Security on every Supabase table so only my user can read or write my rows. Only the public anon key ships in the app. The service role key never goes into app code or the repo.

### Distribution (personal use, not App Store launch)
- iPhone: explain the options and their trade-offs clearly in M0. Installing with a free Apple ID requires re-signing every 7 days, which I will not tolerate. Recommend the realistic path (e.g. paid Apple Developer Program with TestFlight, built via EAS) and its current cost.
- Android: direct APK install or a Play Console internal testing track, whichever is simpler to keep updated.
- Mac: a signed or locally trusted app I can install once, with auto-update if feasible.

## Data model (starting point, refine as needed)
- `Item`: id, type (do | buy | plan_step | journal), title, notes, status (open | done | someday | let_go), due_at, remind_at, completed_at, plan_id, list_group (for buy), price (minor units, currency default NGN), quantity, recurrence_rule, created_at, updated_at, deleted_at
- `Plan`: id, title, target_date, notes, next_step_item_id, archived_at, timestamps
- `JournalEntry`: id, date, text, mood, photo_refs, prompt_id, timestamps
- `Settings`: ritual times, theme, notification prefs
- All entities: UUIDs generated on the device, timestamps for sync, soft delete, `user_id` for Row Level Security.

## Performance budgets
- Cold start to usable capture box: under 1.5 seconds on a mid-range Android phone.
- Capture from widget or hotkey to saved: under 3 seconds total, including typing a short item.
- Every local action (check-off, add, edit) feels instant (under 100 ms).
- Smooth with 10,000+ items and 3+ years of journal entries.

## Data ownership
- One-tap export of everything to JSON and to readable Markdown (journal as dated Markdown files).
- Automatic backups.
- Journal is private: optional app lock with Face ID / fingerprint / Touch ID.

## Explicitly out of scope for v1
Collaboration and sharing lists with others, calendar sync, tags, priorities, subtasks deeper than one level, web clipper, AI chat assistant, Apple Watch / Wear OS. Design the data model so shared lists and calendar sync can be added later without a rewrite.

## Later (after v1, only if I ask)
- **Optional AI**, behind a toggle: smarter capture parsing when rules are unsure, a more personal weekly recap, journal prompt suggestions. Uses my own API key, degrades gracefully offline, and the app stays fully usable with AI off.
- **Optional Airtable mirror:** a scheduled server-side job (e.g. Supabase Edge Function on a cron) that does a one-way batched upsert of changed records into an Airtable base once a day, so I can view and analyze my data there. Airtable is never written back to the app and never becomes the source of truth.

## Milestones (each ends with something I can install and use)
- **M0, Decision note (no code):** chosen stack, sync approach, Mac approach, iPhone distribution path, monthly running cost estimate, the top 3 risks, and the repo structure. Wait for my approval.
- **M1, Daily driver on one phone (target: within the first week):** universal capture with parsing, Today, Done today, Buy list, Journal (one-line entries), local storage only. I start using it daily from this point, and my feedback steers the rest.
- **M2, Sync + second platform:** Supabase, auth, Row Level Security, offline sync across phone and Mac, export.
- **M3, Fast capture everywhere:** widgets, share sheet, Mac menu bar + global hotkey, ritual notifications.
- **M4, The habit loop:** morning and evening rituals, Waiting room triage, Plans with next steps, show-up streak, weekly recap, On this day.
- **M5, Polish:** themes, animations and haptics, app lock, performance pass against the budgets above, Android parity check.

## How to work with me in Claude Code
- This file lives in the repo as `BRIEF.md`. It is the product spec. Do not edit it unless I ask.
- Maintain a `CLAUDE.md` at the repo root with: current milestone, decisions made and why, setup and run commands, environment variables needed (names only, never values), and known issues. Update it at the end of every session so a fresh session can pick up without re-explaining.
- Work one milestone at a time. Before starting a milestone, list what you will build and any decisions you need from me. Ask rather than assume on anything costly to undo: paid services, new major dependencies, schema changes after M2, or anything touching my existing data.
- Commit to git after each working step with a clear message. Never commit secrets: keep them in `.env`, and make sure `.env` is in `.gitignore` from the first commit.
- Write automated tests for capture parsing, sync conflict resolution, offline write queueing and recurrence. Run them before saying a milestone is done.
- Test offline explicitly: a simulated full day of use in airplane mode, then reconnect on two devices with conflicting edits, and confirm nothing is lost or duplicated.
- Prefer few, well-maintained dependencies. Keep the codebase simple enough that one person can maintain it for years.
- At the end of each milestone, give me: exact steps to install it on my devices, what changed, known issues, and what you would change based on how the build felt to use.

## Definition of success
I use the app on at least 5 of 7 days per week for 8 consecutive weeks, and capturing a thought into it feels faster than not capturing it.
