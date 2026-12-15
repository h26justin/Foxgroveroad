import { Sparkles } from 'lucide-react'
import { requireRole } from '@/lib/auth'
import { aiEnabled } from '@/lib/ai/client'
import { EmptyState, PageHeader } from '@/components/ui'
import PlannerClient from './PlannerClient'

// The planner runs a long, high-effort model call from a server action on
// this page; give it room (server actions inherit the page's maxDuration).
export const maxDuration = 300

export default async function TurnoverPlanPage() {
  await requireRole(['admin', 'cleaner'])
  const enabled = await aiEnabled()

  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{ href: '/housekeeping', label: 'Housekeeping' }}
        eyebrow="Housekeeping"
        title="Two-week plan"
        description="A suggested day-by-day cleaning plan built from upcoming check-ins and check-outs, task schedules and recent hours."
      />
      {enabled ? (
        <PlannerClient />
      ) : (
        <EmptyState icon={Sparkles} title="AI planning is off" body="Ask the admin to turn on AI assist to use the planner." />
      )}
    </div>
  )
}
