import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/auth'
import { createTypedClient } from '@/lib/typed-supabase'

/**
 * Legacy "assign beds to a request" page. Bed assignment (per guest, by
 * drag or picker) is done in the /house slide-over now, so old links open
 * the request there with the calendar anchored on its check-in.
 */
export default async function LegacyAssignBedsPage({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<never> {
  await requireAdmin()
  const { id } = await params
  const supabase = await createTypedClient()
  const { data } = await supabase
    .from('booking_requests')
    .select('check_in, status')
    .eq('id', id)
    .maybeSingle()
  if (!data) redirect('/house')
  // /house only loads active records; cancelled or declined ones live on /bookings.
  if (!(['pending', 'approved'] as string[]).includes(data.status ?? '')) redirect('/bookings')
  redirect(`/house?request=${encodeURIComponent(id)}&start=${data.check_in}`)
}
