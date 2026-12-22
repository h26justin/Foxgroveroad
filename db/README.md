# Database

Supabase project: **Foxgrove Road** (`tjqrehklnzrbqzpxatdx`). SQL is never applied from code or CI. The owner runs these files by hand in the Supabase SQL editor.

## Files

| File | What it is |
|---|---|
| `00_live_schema_snapshot.sql` | Read-only reconstruction of the live schema, taken on 2026-12-15 from the system catalogs. It covers enums, tables, constraints, functions, the `cleaner_tasks_today` view, indexes, triggers (including `on_auth_user_created` on `auth.users`), RLS and policies, and the `attachments` storage bucket with its policies. It includes the `heating_*` tables used by the heating hub. This file is the source of truth up to migration 10. |
| `02_…` to `10_…` | **Historical.** These were applied over time, and the live schema has drifted from them. Do not re-run them on top of `00`. |
| `11_improvements.sql` | The Dec 2026 programme: notifications, issue triage columns, new attachment kinds, expense receipts, consumables, maintenance, arrival-token expiry and note, `ai_usage`, feature flags and realtime. It is idempotent. |
| `12_gatherings.sql` | Gatherings (day plan, guests and RSVPs, meals, table settings, recipes, lists) and room climate for Home Assistant. Needs `11`. It is idempotent. |

## Apply order

- **Existing live DB:** run `11_improvements.sql` and any later numbered files, in order.
- **New or empty Supabase project:** run `00_live_schema_snapshot.sql`, then `11_…` onwards.

Every file is written to be safe to re-run. It uses `if not exists`, `drop policy if exists` and `on conflict do nothing`.

## Regenerating types

Once a migration is applied, regenerate the generated types:

```sh
npx supabase gen types typescript --project-id tjqrehklnzrbqzpxatdx --schema public > lib/supabase/database.types.ts
```

(You can also use the Supabase MCP `generate_typescript_types`.) After that, drop the hand-written duplicates from `lib/types/new-tables.ts`.

## Regenerating the snapshot

Re-run the catalog queries described in the header of `00_live_schema_snapshot.sql` (they only read). Alternatively, run `supabase db dump --schema public` with the CLI and then add the storage policies and the `auth.users` trigger.
