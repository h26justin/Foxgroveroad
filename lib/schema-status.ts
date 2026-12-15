import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { isMissingSchemaError } from '@/lib/types/new-tables'

/**
 * Has db/11_improvements.sql been applied? Probes one of its new tables
 * (one-row select; HEAD responses carry no error code). Used where a feature can't detect the migration
 * from its own query — e.g. new attachment kinds guarded by a CHECK
 * constraint. Cached per request.
 */
export const improvementsSchemaApplied = cache(async (): Promise<boolean> => {
  try {
    const supabase = await createClient()
    const { error } = await supabase.from('consumables').select('id').limit(1)
    return !(error && isMissingSchemaError(error))
  } catch {
    return false
  }
})
