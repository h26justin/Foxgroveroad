import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import {
  addTemplate,
  removeTemplate,
} from './actions'
import { BedDouble, ClipboardCheck, X } from 'lucide-react'
import { EmptyState, Icon, PageHeader, SubmitButton } from '@/components/ui'

type TemplateRow = { id: string; room_id: string; name: string; position: number }

export default async function PrearrivalTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const [, sp, supabase] = await Promise.all([
    requireAdmin(),
    searchParams,
    createClient(),
  ])

  const [roomsRes, templatesRes] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, name, floor, room_type')
      .eq('room_type', 'bedroom')
      .order('floor', { ascending: false })
      .order('name'),
    supabase
      .from('prearrival_templates')
      .select('id, room_id, name, position')
      .order('room_id')
      .order('position')
      .order('name'),
  ])
  const rooms = roomsRes.data
  const templates = templatesRes.data

  const templatesByRoom = new Map<string, TemplateRow[]>()
  for (const t of (templates ?? []) as TemplateRow[]) {
    if (!templatesByRoom.has(t.room_id)) templatesByRoom.set(t.room_id, [])
    templatesByRoom.get(t.room_id)!.push(t)
  }

  return (
    <div>
      <PageHeader
        back={{ href: '/house', label: 'House' }}
        eyebrow="Admin"
        title="Pre-arrival templates"
        description="Per-room checklist of things to verify before a guest arrives. Cleaners tick these off in the bedroom organiser."
      />

      {sp.saved && <div className="fg-msg-success mb-4">Saved.</div>}
      {sp.error && <div className="fg-msg-error mb-4">{sp.error}</div>}

      <div className="space-y-5">
        {(rooms ?? []).map((room) => {
          const roomTemplates = templatesByRoom.get(room.id) ?? []
          return (
            <section key={room.id} className="fg-card p-5">
              <h2 className="text-title mb-3 fg-ink inline-flex items-center gap-2">
                <Icon icon={BedDouble} size={20} className="fg-muted" />
                {room.name}
              </h2>

              {roomTemplates.length === 0 ? (
                <p
                  className="text-meta mb-3 fg-muted"
                >
                  No checklist items yet.
                </p>
              ) : (
                <ul className="space-y-1 mb-3">
                  {roomTemplates.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-1 border-b"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <span className="text-small">{t.name}</span>
                      <form action={removeTemplate}>
                        <input
                          type="hidden"
                          name="template_id"
                          value={t.id}
                        />
                        <SubmitButton
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon={<Icon icon={X} size={16} />}
                          aria-label={`Remove “${t.name}”`}
                          className="fg-tone-red"
                        >
                          Remove
                        </SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}

              <form action={addTemplate} className="flex items-center gap-2">
                <input type="hidden" name="room_id" value={room.id} />
                <label className="fg-sr-only" htmlFor={`tpl-${room.id}`}>
                  New checklist item for {room.name}
                </label>
                <input
                  id={`tpl-${room.id}`}
                  name="name"
                  type="text"
                  required
                  placeholder="e.g. Pillows arranged, blinds set, lamp on"
                  className="fg-input"
                  style={{ flex: 1 }}
                />
                <SubmitButton variant="gold">Add</SubmitButton>
              </form>
            </section>
          )
        })}
      </div>

      {(rooms ?? []).length === 0 && (
        <EmptyState icon={ClipboardCheck} title="No bedrooms yet" />
      )}
    </div>
  )
}
