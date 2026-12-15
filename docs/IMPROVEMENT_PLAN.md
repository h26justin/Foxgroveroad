# Foxgrove Road — improvement programme (Dec 2026)

Shared contract for every work stream. Change it here first if a stream needs to deviate.

## Ground rules
- Next.js 16.2 / React 19.2. Read `node_modules/next/dist/docs/` before using an API you are unsure of. `proxy.ts` (not middleware).
- Never apply SQL to the live database from code or tools. New SQL goes in `db/NN_*.sql` files; the owner applies them.
- Code must keep working **before** the new migrations are applied: when a new table/column query errors with Postgres `42P01` (undefined table) or `42703` (undefined column), degrade gracefully (hide the feature / return empty), never crash a page.
- Live types: `lib/supabase/database.types.ts` (generated from production). New tables are NOT in it yet — hand-write types for them in `lib/types/new-tables.ts`.
- Roles: `admin | cleaner | family | pending`. Server actions must call `requireRole([...])` from `lib/auth.ts` (added by Stream A) before any write.
- AI: `@anthropic-ai/sdk` (installed). Default model `claude-opus-5-5`; `claude-fable-5-2` only for the turnover planner. Key: `ANTHROPIC_API_KEY` (server only). If unset, AI buttons are hidden and functions return `{ ok: false, reason: 'disabled' }`.
- Don't commit; the coordinator commits. Run `npx tsc --noEmit` before finishing.

## New database objects (Stream B writes `db/11_improvements.sql`)
- `notifications(id uuid pk default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, kind text not null, title text not null, body text, url text, read_at timestamptz, created_at timestamptz default now())`; index (user_id, created_at desc). RLS: select/update/delete own; insert admin or service role only.
- `issues` add: `priority text not null default 'normal' check (priority in ('low','normal','high','urgent'))`, `assigned_to uuid references profiles(id)`, `due_date date`, `category text`, `ai_summary text`. RLS: family may insert own and select own (`created_by = auth.uid()`).
- `attachments.kind` may now also be `'task_completion'` and `'expense'` (cleaners may insert/select `task_completion`; admin/family `expense`).
- `expenses` add `receipt_attachment_id uuid references attachments(id) on delete set null`, `updated_at timestamptz`.
- `consumables(id, name text not null, location text, unit text default 'each', quantity numeric not null default 0, low_threshold numeric not null default 1, notes text, updated_at timestamptz default now(), updated_by uuid references profiles(id))`. RLS: read approved; insert/update admin+cleaner; delete admin.
- `maintenance_items(id, name text not null, category text, frequency_months int, last_done_on date, next_due_on date, contact_id uuid references contacts(id) on delete set null, notes text, created_at timestamptz default now())`. RLS: read approved; write admin.
- `booking_requests` add `arrival_token_expires_at timestamptz` (null = derive check_out + 2 days).
- `booking_requests` add `arrival_note text` (per-booking welcome note shown only on that booking's arrival packet; written by admins).
- `ai_usage(id, user_id uuid, feature text, model text, input_tokens int, output_tokens int, created_at timestamptz default now())` admin read, service-role insert.
- feature_flags rows (column `name`): `notifications_inbox`, `ai_assist`, `consumables`, `maintenance`, `reports` (enabled true).

## Shared modules
- `lib/auth.ts` → `requireRole(roles: Role[]): Promise<Profile>` (Stream A).
- `lib/notify.ts` → `notify({ userIds | roles, kind, title, body?, url? })`: writes `notifications` rows (service role, tolerant of missing table), sends push, sends email if pref on; called inside `after()` (Stream D).
- `lib/ai/client.ts` → `getAnthropic(): Anthropic | null`, `aiEnabled(): Promise<boolean>` (key set AND `ai_assist` flag not off — async because the flag is in the DB; `aiConfigured(): boolean` is the sync key-only check), `runStructured()`, usage logging (Stream E).
- `lib/ai/receipt.ts` → `extractReceipt(file: { data: Buffer; mimeType: string }): Promise<{ ok: true; date: string|null; amountPence: number|null; category: string|null; description: string|null } | { ok: false; reason: string }>`
- `lib/ai/issue-triage.ts` → `triageIssue(input: { description: string; roomName?: string; image?: { data: Buffer; mimeType: string } }): Promise<{ ok: true; priority: 'low'|'normal'|'high'|'urgent'; category: string; trade: string|null; summary: string } | { ok: false; reason: string }>`
- `components/ui/*` → `Button`, `Dialog` (native `<dialog>`), `Sheet`, `ToastProvider` + `useToast()`, `useConfirm()`, `PageHeader`, `EmptyState`, `Icon` (lucide wrapper) (Stream C).

## Streams and file ownership
- **A Security/correctness**: `lib/auth.ts`, `lib/supabase/*` (not types), `proxy.ts`, `next.config.ts`, `app/login`, `app/signup`, `app/arrival`, `app/api/calendar`, `app/(app)/push`, `app/(app)/attachments/actions.ts`, role checks in every `actions.ts` (minimal edits at the top of each action only), `BookingsCalendar.tsx` hooks fix.
- **B Database**: `db/00_live_schema_snapshot.sql`, `db/11_improvements.sql`, `lib/types/new-tables.ts`.
- **C Design foundation**: `app/globals.css`, `app/layout.tsx`, `app/(app)/layout.tsx`, `app/(app)/TopNav.tsx`, new `app/(app)/BottomNav.tsx`, `components/ui/*`, `public/sw.js`, `public/manifest.json`, `app/**/error.tsx`, `app/not-found.tsx`, `app/offline`, `lib/loading-shells.tsx`.
- Wave 2: **D** notifications + inbox + realtime chat; **E** AI; **F** issues/expenses/task photos/search/consumables/maintenance/reports.
- Wave 3: **G** apply design system across every page; **H** engineering (typed clients, lint to zero, CI, tests, split giant files, retire duplicate `/admin/bookings`).
