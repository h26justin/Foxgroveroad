import { ArrowRight, Lightbulb } from 'lucide-react'
import { Button, Icon, PageHeader } from '@/components/ui'
import { requireProfile } from '@/lib/auth'
import { todayISO } from '@/lib/dates'
import RequestForm from './RequestForm'

export default async function NewBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  await requireProfile()
  const { error } = await searchParams

  const today = todayISO()
  // v45: UTC arithmetic so tomorrow doesn't return today in BST.
  const tomorrow = (() => {
    const d = new Date(today + 'T00:00:00Z')
    d.setUTCDate(d.getUTCDate() + 1)
    return d.toISOString().slice(0, 10)
  })()

  return (
    <div className="max-w-xl">
      <PageHeader
        back={{ href: '/bookings', label: 'Back to bookings' }}
        title="Request a stay"
        description="Pick your dates and tell us about your group. We’ll confirm the bedrooms once approved."
      />

      {/* Availability hint */}
      <div className="fg-callout fg-callout--info mb-6 items-center justify-between flex-wrap">
        <Icon icon={Lightbulb} size={18} />
        <div className="flex-1 min-w-[180px]">Not sure when others are around? Check the house calendar first.</div>
        <Button href="/house" variant="ghost" size="sm" iconRight={<Icon icon={ArrowRight} size={16} />}>
          See availability
        </Button>
      </div>

      {error && <div className="fg-msg-error mb-6">{error}</div>}

      <RequestForm today={today} tomorrow={tomorrow} />
    </div>
  )
}
