-- =============================================================================
-- FOXGROVE ROAD — 11: IMPROVEMENTS (Dec 2026 programme)
-- =============================================================================
-- Implements "New database objects" in docs/IMPROVEMENT_PLAN.md:
--   1. notifications (in-app inbox)
--   2. issues: priority / assigned_to / due_date / category / ai_summary,
--      and family members may report + see their own issues
--   3. attachments: new kinds 'task_completion' and 'expense'; storage_path
--      pinned to <kind>/<entity_id>/, immutable key columns, insert needs
--      a caller-owned storage object
--   4. expenses: receipt_attachment_id, updated_at
--   5. consumables
--   6. maintenance_items
--   7. booking_requests: arrival_token_expires_at, arrival_note
--   8. ai_usage
--   9. feature_flags rows
--  10. realtime publication for messages + notifications
--
-- Apply AFTER db/00_live_schema_snapshot.sql (or on the live DB, which
-- matches it). Run in the Supabase SQL editor as the postgres role.
-- Safe to re-run: if not exists / drop policy if exists / on conflict.
--
-- Uses the existing helpers is_admin(), is_approved() (SECURITY DEFINER) and
-- fg_is_admin()/fg_is_cleaner(). Service role bypasses RLS, so "service role
-- only" inserts simply have no insert policy for authenticated users.
-- =============================================================================

-- Small shared helper: keep updated_at current on UPDATE.
create or replace function public.fg_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Role check for "admin or family" (no existing helper). SECURITY DEFINER so
-- it is safe inside policies regardless of profiles RLS.
create or replace function public.fg_is_admin_or_family()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from profiles
     where id = auth.uid()
       and role in ('admin', 'family')
       and is_deleted = false
  );
$$;


-- ─── 1. NOTIFICATIONS ────────────────────────────────────────────────────────
create table if not exists public.notifications (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  kind        text        not null,
  title       text        not null,
  body        text,
  url         text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
-- Fast unread badge count.
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = auth.uid());

-- Admins may insert from the browser; everything else goes through the
-- service role (lib/notify.ts), which bypasses RLS.
drop policy if exists notifications_insert_admin on public.notifications;
create policy notifications_insert_admin on public.notifications
  for insert to authenticated
  with check (is_admin());


-- ─── 2. ISSUES ───────────────────────────────────────────────────────────────
alter table public.issues add column if not exists priority    text not null default 'normal';
alter table public.issues add column if not exists assigned_to uuid references public.profiles(id) on delete set null;
alter table public.issues add column if not exists due_date    date;
alter table public.issues add column if not exists category    text;
alter table public.issues add column if not exists ai_summary  text;

do $$ begin
  alter table public.issues add constraint issues_priority_check
    check (priority in ('low', 'normal', 'high', 'urgent'));
exception when duplicate_object then null;
end $$;

create index if not exists idx_issues_assigned_to on public.issues (assigned_to) where assigned_to is not null;
create index if not exists idx_issues_open_priority on public.issues (priority, created_at desc) where status = 'open';

-- Existing live policies:
--   insert: created_by = me AND (admin OR cleaner)
--   select: admin OR cleaner
--   update: admin, or cleaner on own open issue
--   delete: admin
-- New: family may insert their own and see their own. Cleaners may also see
-- issues assigned to them (already covered: cleaners see all).
drop policy if exists issues_insert on public.issues;
create policy issues_insert on public.issues
  for insert to public
  with check (
    created_by = auth.uid()
    and (fg_is_admin() or fg_is_cleaner() or fg_is_admin_or_family())
  );

drop policy if exists issues_select on public.issues;
create policy issues_select on public.issues
  for select to public
  using (
    fg_is_admin()
    or fg_is_cleaner()
    or (created_by = auth.uid() and is_approved())
  );
-- issues_update / issues_delete unchanged.


-- ─── 3. ATTACHMENTS: new kinds ───────────────────────────────────────────────
-- Live check constraint allowed: issue, prearrival_check, booking, damage,
-- general, room. The app (lib/attachments.ts) also uses 'oneshot_task',
-- which the live constraint REJECTS — included here to fix that.
alter table public.attachments drop constraint if exists attachments_kind_check;
alter table public.attachments add constraint attachments_kind_check
  check (kind in (
    'issue', 'prearrival_check', 'booking', 'damage', 'general', 'room',
    'oneshot_task', 'task_completion', 'expense'
  ));

-- storage_path must live under <kind>/<entity_id>/ — exactly how
-- app/(app)/attachments/actions.ts builds it (`${kind}/${entityId}/<uuid>.<ext>`).
-- Without this a row could point at someone else's file and, because the
-- storage read policy keys off a visible row with a matching storage_path,
-- grant read access to it. Added NOT VALID, then validated only when no
-- existing row violates it (the live table is empty; an old bad row would
-- otherwise abort the whole migration).
alter table public.attachments drop constraint if exists attachments_storage_path_check;
alter table public.attachments add constraint attachments_storage_path_check
  check (storage_path like kind || '/' || entity_id::text || '/%'
         and storage_path not like '%..%') not valid;
do $$
begin
  if not exists (
    select 1 from public.attachments
     where not (storage_path like kind || '/' || entity_id::text || '/%'
                and storage_path not like '%..%')
  ) then
    alter table public.attachments validate constraint attachments_storage_path_check;
  else
    raise notice 'attachments_storage_path_check left NOT VALID: existing rows violate it';
  end if;
end $$;

-- storage_path / kind / entity_id / created_by are fixed once written, so
-- an uploader (who may UPDATE their own row, e.g. the caption) can't
-- re-point it. Service role and direct SQL (auth.uid() null) are exempt,
-- and created_by may be cleared (profile deletion sets it NULL).
create or replace function public.fg_attachments_immutable()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.storage_path is distinct from old.storage_path
     or new.kind is distinct from old.kind
     or new.entity_id is distinct from old.entity_id
     -- created_by may go to NULL: that's the profiles FK's ON DELETE SET NULL.
     or (new.created_by is distinct from old.created_by and new.created_by is not null) then
    raise exception 'attachments: storage_path, kind, entity_id and created_by cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists attachments_immutable on public.attachments;
create trigger attachments_immutable
  before update on public.attachments
  for each row execute function public.fg_attachments_immutable();

-- True when the caller uploaded the storage object at `path` in the
-- attachments bucket. SECURITY DEFINER because a plain subquery on
-- storage.objects inside the insert policy would itself be filtered by the
-- storage select policy, which needs an attachments row that doesn't exist
-- yet. storage.objects' uploader column is `owner` (as used by the
-- fg_attachments_storage_* policies in db/00). The app uploads the object
-- as the user first, then inserts the row, so owner = auth.uid().
create or replace function public.fg_owns_attachment_object(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from storage.objects o
     where o.bucket_id = 'attachments'
       and o.name = p_path
       and o.owner = auth.uid()
  );
$$;
revoke all on function public.fg_owns_attachment_object(text) from public;
grant execute on function public.fg_owns_attachment_object(text) to authenticated;

-- Insert: as before, plus
--   the storage object must exist and have been uploaded by the caller
--   cleaners: task_completion
--   family:   expense (admins can already insert anything)
--   family:   issue photos for issues they reported (new family issue flow)
drop policy if exists attachments_insert on public.attachments;
create policy attachments_insert on public.attachments
  for insert to public
  with check (
    created_by = auth.uid()
    and public.fg_owns_attachment_object(attachments.storage_path)
    and (
      fg_is_admin()
      or (fg_is_cleaner() and kind in ('issue', 'prearrival_check', 'room', 'damage', 'general', 'task_completion'))
      or (kind = 'booking' and exists (
            select 1 from bookings b
             where b.id = attachments.entity_id and b.requested_by = auth.uid()))
      or (kind = 'expense' and fg_is_admin_or_family())
      or (kind = 'issue' and exists (
            select 1 from issues i
             where i.id = attachments.entity_id and i.created_by = auth.uid()))
    )
  );

-- Select: as before, plus
--   cleaners: task_completion
--   admin/family: expense
--   anyone: photos on issues they reported
drop policy if exists attachments_select on public.attachments;
create policy attachments_select on public.attachments
  for select to public
  using (
    fg_is_admin()
    or (fg_is_cleaner() and (
          created_by = auth.uid()
          or kind in ('issue', 'prearrival_check', 'room', 'oneshot_task', 'task_completion')))
    or (kind = 'booking' and exists (
          select 1 from bookings b
           where b.id = attachments.entity_id and b.requested_by = auth.uid()))
    or (kind = 'expense' and fg_is_admin_or_family())
    or (kind = 'issue' and exists (
          select 1 from issues i
           where i.id = attachments.entity_id and i.created_by = auth.uid()))
  );
-- attachments_update / attachments_delete unchanged (admin or own row).
-- storage.objects select is gated on a visible attachments row, so the
-- policies above also govern who can download the file.


-- ─── 4. EXPENSES ─────────────────────────────────────────────────────────────
alter table public.expenses add column if not exists receipt_attachment_id uuid
  references public.attachments(id) on delete set null;
alter table public.expenses add column if not exists updated_at timestamptz;

drop trigger if exists expenses_touch_updated_at on public.expenses;
create trigger expenses_touch_updated_at
  before update on public.expenses
  for each row execute function public.fg_touch_updated_at();


-- ─── 5. CONSUMABLES ──────────────────────────────────────────────────────────
create table if not exists public.consumables (
  id             uuid        primary key default gen_random_uuid(),
  name           text        not null check (length(name) between 1 and 200),
  location       text,
  unit           text        default 'each',
  quantity       numeric     not null default 0 check (quantity >= 0),
  low_threshold  numeric     not null default 1 check (low_threshold >= 0),
  notes          text,
  updated_at     timestamptz not null default now(),
  updated_by     uuid        references public.profiles(id) on delete set null
);

create index if not exists consumables_name_idx on public.consumables (name);

drop trigger if exists consumables_touch_updated_at on public.consumables;
create trigger consumables_touch_updated_at
  before update on public.consumables
  for each row execute function public.fg_touch_updated_at();

alter table public.consumables enable row level security;

drop policy if exists consumables_read on public.consumables;
create policy consumables_read on public.consumables
  for select to authenticated
  using (is_approved());

drop policy if exists consumables_insert on public.consumables;
create policy consumables_insert on public.consumables
  for insert to authenticated
  with check (is_admin() or fg_is_cleaner());

drop policy if exists consumables_update on public.consumables;
create policy consumables_update on public.consumables
  for update to authenticated
  using (is_admin() or fg_is_cleaner())
  with check (is_admin() or fg_is_cleaner());

drop policy if exists consumables_delete on public.consumables;
create policy consumables_delete on public.consumables
  for delete to authenticated
  using (is_admin());


-- ─── 6. MAINTENANCE ITEMS ────────────────────────────────────────────────────
create table if not exists public.maintenance_items (
  id                uuid        primary key default gen_random_uuid(),
  name              text        not null check (length(name) between 1 and 200),
  category          text,
  frequency_months  int         check (frequency_months is null or frequency_months > 0),
  last_done_on      date,
  next_due_on       date,
  contact_id        uuid        references public.contacts(id) on delete set null,
  notes             text,
  created_at        timestamptz not null default now()
);

create index if not exists maintenance_items_next_due_idx on public.maintenance_items (next_due_on);

alter table public.maintenance_items enable row level security;

drop policy if exists maintenance_items_read on public.maintenance_items;
create policy maintenance_items_read on public.maintenance_items
  for select to authenticated
  using (is_approved());

drop policy if exists maintenance_items_admin_write on public.maintenance_items;
create policy maintenance_items_admin_write on public.maintenance_items
  for all to authenticated
  using (is_admin())
  with check (is_admin());


-- ─── 7. BOOKING REQUESTS ─────────────────────────────────────────────────────
-- null expiry = derive (check_out + 2 days) in app code.
alter table public.booking_requests add column if not exists arrival_token_expires_at timestamptz;
-- Per-booking welcome note shown only on that booking's arrival packet.
-- Admin-written; existing booking_requests RLS (admin all) covers it.
alter table public.booking_requests add column if not exists arrival_note text;


-- ─── 8. AI USAGE ─────────────────────────────────────────────────────────────
create table if not exists public.ai_usage (
  id             uuid        primary key default gen_random_uuid(),
  user_id        uuid        references public.profiles(id) on delete set null,
  feature        text        not null,
  model          text        not null,
  input_tokens   int,
  output_tokens  int,
  created_at     timestamptz not null default now()
);

create index if not exists ai_usage_created_idx on public.ai_usage (created_at desc);
-- Per-user hourly rate limit (lib/ai/client.ts checkRateLimit).
create index if not exists ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);

alter table public.ai_usage enable row level security;

-- Admin read only; inserts come from the service role (bypasses RLS).
drop policy if exists ai_usage_admin_read on public.ai_usage;
create policy ai_usage_admin_read on public.ai_usage
  for select to authenticated
  using (is_admin());


-- ─── 9. FEATURE FLAGS ────────────────────────────────────────────────────────
insert into public.feature_flags (name, enabled) values
  ('notifications_inbox', true),
  ('ai_assist',           true),
  ('consumables',         true),
  ('maintenance',         true),
  ('reports',             true)
on conflict (name) do nothing;


-- ─── 10. REALTIME ────────────────────────────────────────────────────────────
-- Live publication supabase_realtime currently contains no tables.
-- Adds messages (chat) and notifications (inbox badge). Realtime respects RLS.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
    ) then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
    ) then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;

-- End of 11.
