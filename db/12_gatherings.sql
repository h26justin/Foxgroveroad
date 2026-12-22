-- =============================================================================
-- FOXGROVE ROAD — 12: GATHERINGS, TABLE SETTINGS, RECIPES, ROOM CLIMATE
-- =============================================================================
--   1. gatherings              a hosted occasion (Christmas, a birthday weekend…)
--   2. gathering_guests        who is coming, RSVP, travel, diet, invite link
--   3. gathering_items         the day plan: meals, outings, deliveries…
--   4. gathering_tasks         shared lists: to do, shopping, orders, staff tasks
--   5. tableware + settings    what we own, and what each meal is laid with
--   6. recipes                 plus which recipes are used at which meal
--   7. climate_*               pre-heat / pre-cool rooms through Home Assistant
--   8. feature flags
--
-- Apply AFTER db/11_improvements.sql (uses fg_is_admin_or_family() and
-- fg_touch_updated_at() from it). Run in the Supabase SQL editor.
-- Safe to re-run. Does not touch the separate heating_* hub tables.
-- =============================================================================

-- ─── 1. GATHERINGS ───────────────────────────────────────────────────────────
create table if not exists public.gatherings (
  id             uuid        primary key default gen_random_uuid(),
  name           text        not null check (length(name) between 1 and 120),
  starts_on      date        not null,
  ends_on        date        not null,
  description    text,
  -- When true, guests see the plan on their arrival link / invite link.
  guest_visible  boolean     not null default false,
  created_by     uuid        references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists gatherings_dates_idx on public.gatherings (starts_on, ends_on);

-- ─── 2. GUESTS ───────────────────────────────────────────────────────────────
create table if not exists public.gathering_guests (
  id                  uuid        primary key default gen_random_uuid(),
  gathering_id        uuid        not null references public.gatherings(id) on delete cascade,
  guest_id            uuid        references public.guests(id) on delete set null,
  booking_request_id  uuid        references public.booking_requests(id) on delete set null,
  name                text        not null check (length(name) between 1 and 120),
  is_child            boolean     not null default false,
  rsvp                text        not null default 'invited' check (rsvp in ('invited','yes','maybe','no')),
  staying             text        not null default 'house' check (staying in ('house','offsite','day')),
  offsite_place       text,
  diet                text,
  -- Travel. *_time is the landing / take-off time when *_by_flight, otherwise
  -- the time they reach / leave the house.
  arrives_on          date,
  arrives_time        time,
  arrives_by_flight   boolean     not null default false,
  arrives_detail      text,
  leaves_on           date,
  leaves_time         time,
  leaves_by_flight    boolean     not null default false,
  leaves_detail       text,
  needs_taxi          boolean     not null default false,
  notes               text,
  invite_token        text        unique check (invite_token is null or invite_token ~ '^[a-f0-9]{48}$'),
  responded_at        timestamptz,
  created_at          timestamptz not null default now(),
  check (arrives_on is null or leaves_on is null or leaves_on >= arrives_on)
);
create index if not exists gathering_guests_gathering_idx on public.gathering_guests (gathering_id);
create index if not exists gathering_guests_request_idx on public.gathering_guests (booking_request_id);

-- ─── 3. DAY PLAN ─────────────────────────────────────────────────────────────
create table if not exists public.gathering_items (
  id             uuid        primary key default gen_random_uuid(),
  gathering_id   uuid        not null references public.gatherings(id) on delete cascade,
  day            date        not null,
  at_time        time,
  kind           text        not null default 'other' check (kind in ('meal','outing','delivery','collection','other')),
  title          text        not null check (length(title) between 1 and 200),
  details        text,
  guest_visible  boolean     not null default true,
  -- null = everyone who is around that day; otherwise gathering_guests ids.
  attendee_ids   uuid[],
  -- Meals only:
  hosts_eating   int         not null default 2 check (hosts_eating between 0 and 50),
  covers         int         check (covers between 0 and 500),   -- overrides the count
  lay_by         time,
  table_notes    text,
  created_at     timestamptz not null default now()
);
create index if not exists gathering_items_day_idx on public.gathering_items (gathering_id, day, at_time);

-- ─── 4. LISTS ────────────────────────────────────────────────────────────────
create table if not exists public.gathering_tasks (
  id             uuid        primary key default gen_random_uuid(),
  gathering_id   uuid        not null references public.gatherings(id) on delete cascade,
  list           text        not null default 'todo' check (list in ('todo','shopping','order','staff')),
  title          text        not null check (length(title) between 1 and 300),
  notes          text,
  assigned_to    uuid        references public.profiles(id) on delete set null,
  due_on         date,
  done_at        timestamptz,
  done_by        uuid        references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists gathering_tasks_gathering_idx on public.gathering_tasks (gathering_id, list);
create index if not exists gathering_tasks_staff_idx on public.gathering_tasks (due_on) where list = 'staff' and done_at is null;

-- ─── 5. TABLEWARE ────────────────────────────────────────────────────────────
create table if not exists public.tableware (
  id          uuid        primary key default gen_random_uuid(),
  name        text        not null check (length(name) between 1 and 120),
  category    text,
  quantity    int         not null default 0 check (quantity >= 0),
  location    text,
  notes       text,
  created_at  timestamptz not null default now()
);

create table if not exists public.gathering_item_tableware (
  item_id       uuid     not null references public.gathering_items(id) on delete cascade,
  tableware_id  uuid     not null references public.tableware(id) on delete cascade,
  per_person    numeric(5,2) not null default 1 check (per_person >= 0),
  extra         int      not null default 0 check (extra >= 0),
  primary key (item_id, tableware_id)
);

-- ─── 6. RECIPES ──────────────────────────────────────────────────────────────
create table if not exists public.recipes (
  id           uuid        primary key default gen_random_uuid(),
  title        text        not null check (length(title) between 1 and 160),
  category     text,
  serves       int         check (serves > 0),
  diet_notes   text,
  ingredients  text        not null default '',   -- one per line
  method       text        not null default '',   -- one step per line
  -- [{ "before": minutes before serving, "text": "…" }]
  timeline     jsonb       not null default '[]'::jsonb check (jsonb_typeof(timeline) = 'array'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.gathering_item_recipes (
  item_id    uuid not null references public.gathering_items(id) on delete cascade,
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  primary key (item_id, recipe_id)
);

-- ─── 7. ROOM CLIMATE (Home Assistant) ────────────────────────────────────────
create table if not exists public.climate_settings (
  id               text        primary key default 'singleton' check (id = 'singleton'),
  enabled          boolean     not null default false,      -- master switch, off until set up
  heat_start       time        not null default '12:00',    -- the day BEFORE check-in
  cool_start       time        not null default '08:00',    -- the morning OF check-in
  heat_months      int[]       not null default '{10,11,12,1,2,3,4}',
  cool_months      int[]       not null default '{6,7,8,9}',
  last_seen_at     timestamptz,                             -- last call from Home Assistant
  updated_at       timestamptz not null default now()
);
insert into public.climate_settings (id) values ('singleton') on conflict (id) do nothing;

create table if not exists public.climate_rooms (
  room_id        uuid         primary key references public.rooms(id) on delete cascade,
  enabled        boolean      not null default true,
  heat_entity    text         check (heat_entity ~ '^climate\.[a-z0-9_]+$'),
  heat_temp      numeric(3,1) not null default 20 check (heat_temp between 12 and 25),
  setback_temp   numeric(3,1) not null default 16 check (setback_temp between 5 and 22),
  cool_entity    text         check (cool_entity ~ '^climate\.[a-z0-9_]+$'),
  cool_temp      numeric(3,1) not null default 21 check (cool_temp between 16 and 28),
  -- Last reading reported by Home Assistant.
  current_temp   numeric(4,1),
  reading_at     timestamptz,
  updated_at     timestamptz  not null default now()
);

-- One row per instruction Home Assistant has carried out. `command_id` is
-- deterministic (stay + action), which is what makes delivery run-once.
create table if not exists public.climate_log (
  command_id   text        primary key check (length(command_id) between 1 and 200),
  room_id      uuid        not null references public.rooms(id) on delete cascade,
  stay_key     text        not null,
  action       text        not null check (action in ('heat','cool','reset_heat','reset_cool')),
  entity_id    text        not null,
  temperature  numeric(4,1),
  done_at      timestamptz not null default now()
);
create index if not exists climate_log_room_idx on public.climate_log (room_id, done_at desc);

-- ─── updated_at triggers ─────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['gatherings','recipes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.fg_touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- ─── RLS ─────────────────────────────────────────────────────────────────────
-- Approved users read; admin + family write. Exceptions below.
do $$
declare t text;
begin
  foreach t in array array[
    'gatherings','gathering_guests','gathering_items','tableware',
    'gathering_item_tableware','recipes','gathering_item_recipes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (is_approved())', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (fg_is_admin_or_family()) with check (fg_is_admin_or_family())', t || '_write', t);
  end loop;
end $$;

-- Lists can mention costs and orders: cleaners only see (and tick) 'staff' rows.
alter table public.gathering_tasks enable row level security;
drop policy if exists gathering_tasks_host_all on public.gathering_tasks;
create policy gathering_tasks_host_all on public.gathering_tasks
  for all to authenticated
  using (fg_is_admin_or_family()) with check (fg_is_admin_or_family());
drop policy if exists gathering_tasks_staff_read on public.gathering_tasks;
create policy gathering_tasks_staff_read on public.gathering_tasks
  for select to authenticated
  using (list = 'staff' and is_approved());
drop policy if exists gathering_tasks_staff_tick on public.gathering_tasks;
create policy gathering_tasks_staff_tick on public.gathering_tasks
  for update to authenticated
  using (list = 'staff' and is_approved() and fg_is_cleaner())
  with check (list = 'staff' and is_approved() and fg_is_cleaner());

-- Climate: admin only. Home Assistant goes through the API (service role).
do $$
declare t text;
begin
  foreach t in array array['climate_settings','climate_rooms','climate_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (is_admin()) with check (is_admin())', t || '_admin', t);
  end loop;
end $$;

-- ─── 8. FEATURE FLAGS ────────────────────────────────────────────────────────
insert into public.feature_flags (name, enabled) values
  ('gatherings', true),
  ('climate',    true)
on conflict (name) do nothing;

-- End of 12.
