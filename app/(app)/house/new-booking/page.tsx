import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireProfile } from '@/lib/auth'
import { createTypedClient } from '@/lib/typed-supabase'
import NewBookingClient from './NewBookingClient'

export default async function NewBookingPage() {
  const [profile, supabase] = await Promise.all([requireProfile(), createTypedClient()])
  if (profile.role !== 'admin') redirect('/house')

  const [{ data: guestsRaw }, { data: roomsRaw }, { data: allProfiles }] = await Promise.all([
    // All known guests (linked or not) — also tells us which accounts are
    // already linked to a guest.
    supabase
      .from('guests')
      .select('id, full_name, linked_profile_id, profiles:profiles!guests_linked_profile_id_fkey(role)')
      .order('full_name'),
    // Bedrooms for the per-guest room picker (create + assign in one go).
    supabase
      .from('rooms')
      .select('id, name, floor, is_owner_room')
      .eq('room_type', 'bedroom')
      .order('floor', { ascending: false })
      .order('name'),
    supabase
      .from('profiles')
      .select('id, full_name, role')
      .in('role', ['admin', 'family'])
      .order('full_name'),
  ])

  const guests = guestsRaw ?? []
  const allGuests = guests.map((g) => ({
    id: g.id,
    full_name: g.full_name,
    linked: !!g.linked_profile_id,
    role: g.profiles?.role ?? null,
  }))
  const rooms = (roomsRaw ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    floor: r.floor ?? 0,
    is_owner_room: !!r.is_owner_room,
  }))
  // Accounts not yet linked to a guest, for the optional "link to account"
  // picker on a newly typed guest.
  const linkedSet = new Set(guests.map((g) => g.linked_profile_id).filter(Boolean))
  const linkableProfiles = (allProfiles ?? []).filter((p) => !linkedSet.has(p.id))

  return (
    <div className="max-w-2xl">
      <div className="mb-4">
        <Link
          href="/house"
          className="text-xs fg-mono inline-flex items-center gap-1"
          style={{ color: 'var(--color-muted)' }}
        >
          ← House
        </Link>
      </div>
      <h1 className="text-3xl mb-1" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
        New booking
      </h1>
      <p className="text-sm fg-mono mb-6" style={{ color: 'var(--color-muted)' }}>
        Pick the dates, list who&apos;s staying, and we&apos;ll take you to the booking panel to assign beds.
      </p>
      <NewBookingClient allGuests={allGuests} linkableProfiles={linkableProfiles} rooms={rooms} />
    </div>
  )
}
