// Types for objects added by db/11_improvements.sql. They are not in the
// generated lib/supabase/database.types.ts until that migration is applied
// and types are regenerated. Keep in sync with docs/IMPROVEMENT_PLAN.md.

export type IssuePriority = 'low' | 'normal' | 'high' | 'urgent'
export const ISSUE_PRIORITIES: IssuePriority[] = ['low', 'normal', 'high', 'urgent']

export type NotificationRow = {
  id: string
  user_id: string
  kind: string
  title: string
  body: string | null
  url: string | null
  read_at: string | null
  created_at: string
}

export type ConsumableRow = {
  id: string
  name: string
  location: string | null
  unit: string
  quantity: number
  low_threshold: number
  notes: string | null
  updated_at: string
  updated_by: string | null
}

export type MaintenanceItemRow = {
  id: string
  name: string
  category: string | null
  frequency_months: number | null
  last_done_on: string | null
  next_due_on: string | null
  contact_id: string | null
  notes: string | null
  created_at: string
}

export type AiUsageRow = {
  id: string
  user_id: string | null
  feature: string
  model: string
  input_tokens: number | null
  output_tokens: number | null
  created_at: string
}

/** Columns added to existing tables. */
export type IssueExtras = {
  priority: IssuePriority
  assigned_to: string | null
  due_date: string | null
  category: string | null
  ai_summary: string | null
}
export type ExpenseExtras = {
  receipt_attachment_id: string | null
  updated_at: string | null
}
export type BookingRequestExtras = {
  arrival_token_expires_at: string | null
  arrival_note: string | null
}

/** Postgres errors meaning "migration 11 not applied yet". */
export function isMissingSchemaError(err: { code?: string } | null | undefined): boolean {
  return err?.code === '42P01' || err?.code === '42703' || err?.code === 'PGRST204' || err?.code === 'PGRST205'
}
