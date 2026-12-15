import { redirect } from 'next/navigation'

/** The legacy bookings calendar now lives on /house. */
export default function LegacyBookingsPage(): never {
  redirect('/house')
}
