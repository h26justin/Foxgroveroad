import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import type { Database, Tables } from '@/lib/supabase/database.types'

/** Supabase client typed against the generated live schema. */
export type TypedClient = SupabaseClient<Database>

/** Convenience row type: `Row<'bookings'>`. */
export type Row<T extends keyof Database['public']['Tables']> = Tables<T>

/**
 * The per-request server client (`createClient()`), typed with the
 * generated `Database` so `.from('x').select(...)` results — including
 * embedded relations — are checked by TypeScript instead of being `any`.
 *
 * Only use this for tables that exist in database.types.ts. Tables added
 * by pending migrations (lib/types/new-tables.ts) still need the untyped
 * client until types are regenerated.
 */
export async function createTypedClient(): Promise<TypedClient> {
  return (await createClient()) as unknown as TypedClient
}
