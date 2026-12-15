import { Bath, BedDouble, CookingPot, DoorOpen, House, Sofa, UtensilsCrossed, WashingMachine, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { DoorClosed } from 'lucide-react'
import { EmptyState, Icon, PageHeader } from '@/components/ui'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { floorLabel } from '@/lib/floors'

// Cache for 60s — rooms + task counts don't change often. revalidatePath()
// on the actions will bust the cache when an admin edits something.
export const revalidate = 60

const TYPE_META: Record<
  string,
  { label: string; icon: LucideIcon; color: string }
> = {
  bedroom: { label: 'Bedroom', icon: BedDouble, color: 'var(--color-blue)' },
  bathroom: { label: 'Bathroom', icon: Bath, color: 'var(--color-blue)' },
  kitchen: { label: 'Kitchen', icon: CookingPot, color: 'var(--color-amber)' },
  dining: { label: 'Dining', icon: UtensilsCrossed, color: 'var(--color-amber)' },
  living: { label: 'Living', icon: Sofa, color: 'var(--color-green)' },
  utility: { label: 'Utility', icon: WashingMachine, color: 'var(--color-muted)' },
  common: { label: 'Common', icon: DoorOpen, color: 'var(--color-muted)' },
  global: { label: 'Global', icon: House, color: 'var(--color-gold)' },
}

const STATUS_META: Record<
  string,
  { label: string; color: string }
> = {
  clean: { label: 'Clean', color: 'var(--color-green)' },
  occupied: { label: 'Occupied', color: 'var(--color-blue)' },
  needs_cleaning: { label: 'Needs cleaning', color: 'var(--color-red)' },
  in_progress: { label: 'Being cleaned', color: 'var(--color-amber)' },
  ready: { label: 'Ready', color: 'var(--color-green)' },
}

type RoomRow = {
  id: string
  name: string
  floor: number
  room_type: string
  is_owner_room: boolean | null
  cleaning_status: string | null
  beds: { id: string; name: string; bed_type: string }[] | null
}

export default async function AdminRoomsPage() {
  const [, supabase] = await Promise.all([requireAdmin(), createClient()])

  const [roomsRes, taskRowsRes] = await Promise.all([
    supabase
      .from('rooms')
      .select(
        'id, name, floor, room_type, is_owner_room, cleaning_status, beds(id, name, bed_type)'
      )
      .order('floor', { ascending: false })
      .order('name'),
    supabase.from('task_templates').select('room_id'),
  ])
  const rooms = roomsRes.data
  const taskRows = taskRowsRes.data

  const taskCountByRoom = new Map<string, number>()
  for (const r of taskRows ?? []) {
    const id = (r as { room_id: string }).room_id
    taskCountByRoom.set(id, (taskCountByRoom.get(id) ?? 0) + 1)
  }

  const byFloor = new Map<number, RoomRow[]>()
  for (const r of (rooms ?? []) as unknown as RoomRow[]) {
    if (!byFloor.has(r.floor)) byFloor.set(r.floor, [])
    byFloor.get(r.floor)!.push(r)
  }

  const floorOrder = Array.from(byFloor.keys()).sort((a, b) => b - a)

  const totalRooms = rooms?.length ?? 0
  const totalBedrooms =
    rooms?.filter((r) => r.room_type === 'bedroom').length ?? 0
  const totalBeds =
    rooms?.reduce((acc, r) => acc + ((r.beds as unknown[] | null) || []).length, 0) ?? 0
  const totalTasks = taskRows?.length ?? 0

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="Rooms"
        description={
          <>
          {totalRooms} room{totalRooms === 1 ? '' : 's'} ·{' '}
          {totalBedrooms} bedroom{totalBedrooms === 1 ? '' : 's'} ·{' '}
          {totalBeds} bed{totalBeds === 1 ? '' : 's'} ·{' '}
          {totalTasks} task{totalTasks === 1 ? '' : 's'}
          </>
        }
      />

      {floorOrder.map((floor) => {
        const floorRooms = byFloor.get(floor) ?? []
        return (
          <section key={floor} className="mb-10">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="fg-section-title" style={{ marginBottom: 0 }}>
                {floorLabel(floor)}
              </h2>
              <span
                className="text-meta fg-muted"
              >
                {floorRooms.length} room{floorRooms.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {floorRooms.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  taskCount={taskCountByRoom.get(room.id) ?? 0}
                />
              ))}
            </div>
          </section>
        )
      })}

      {totalRooms === 0 && (
        <EmptyState
          icon={DoorClosed}
          title="No rooms set up yet"
          body="Run the rooms migration in Supabase to seed the Foxgrove rooms."
        />
      )}

      {totalTasks === 0 && totalRooms > 0 && (
        <div
          className="fg-card mt-10 p-5"
          style={{ borderLeft: '4px solid var(--color-amber)' }}
        >
          <div className="fg-section-label mb-2 fg-tone-amber">
            No task templates yet
          </div>
          <p className="text-small fg-ink">
            Run the task-templates ingestion SQL in Supabase to load the
            cleaning checklists captured from your old Sweepy setup.
          </p>
        </div>
      )}
    </div>
  )
}

function RoomCard({
  room,
  taskCount,
}: {
  room: RoomRow
  taskCount: number
}) {
  const typeMeta = TYPE_META[room.room_type] ?? TYPE_META.common
  const status = room.cleaning_status ? (STATUS_META[room.cleaning_status] ?? null) : null
  const beds = room.beds ?? []

  return (
    <Link
      href={`/admin/rooms/${room.id}`}
      className="fg-card fg-card-hover block p-4"
      style={{
        borderLeft: `3px solid ${typeMeta.color}`,
      }}
    >
      <div className="flex items-baseline justify-between mb-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <Icon icon={typeMeta.icon} size={18} className="fg-muted self-center" />
          <h3
            className="text-base truncate fg-ink"
          >
            {room.name}
          </h3>
        </div>
        {room.is_owner_room && (
          <span
            className="text-label uppercase shrink-0 ml-2 fg-tone-gold"
          >
            owner only
          </span>
        )}
      </div>

      <div className="flex items-center gap-3 mt-2 flex-wrap">
        <span
          className="text-meta fg-muted"
        >
          {typeMeta.label}
        </span>

        {beds.length > 0 && (
          <span
            className="text-meta fg-muted"
          >
            · {beds.length} bed{beds.length === 1 ? '' : 's'}
          </span>
        )}

        <span
          className="text-meta fg-muted"
        >
          · {taskCount} task{taskCount === 1 ? '' : 's'}
        </span>

        {status && (
          <span
            className="text-label uppercase ml-auto"
            style={{
              color: status.color,
              fontWeight: 600,
            }}
          >
            {status.label}
          </span>
        )}
      </div>

      {beds.length > 0 && (
        <div className="text-meta mt-2 pt-2 border-t fg-muted" style={{ borderColor: 'var(--color-border)' }}>
          {beds.map((b) => b.name).join(' · ')}
        </div>
      )}
    </Link>
  )
}
