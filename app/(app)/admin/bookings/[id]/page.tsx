import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/auth'
import { createTypedClient } from '@/lib/typed-supabase'

/**
 * Legacy bed-booking detail page. Everything it offered (who/when, bed,
 * the rest of the party, removing a bed) is in the /house slide-over, so
 * old links land there — with the calendar window anchored on the stay
 * so the booking is in view.
 */
export default async function LegacyBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<never> {
  await requireAdmin()
  const { id } = await params
  const supabase = await createTypedClient()
  const { data } = await supabase
    .from('bookings')
    .select('check_in, status')
    .eq('id', id)
    .maybeSingle()
  if (!data) redirect('/house')
  // /house only loads active records; cancelled or declined ones live on /bookings.
  if (!(['approved'] as string[]).includes(data.status ?? '')) redirect('/bookings')
  redirect(`/house?booking=${encodeURIComponent(id)}&start=${data.check_in}`)
}
