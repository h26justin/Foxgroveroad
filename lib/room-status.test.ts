import { describe, expect, it } from 'vitest'
import { getAllRoomStatuses } from './room-status'

type Tables = Record<string, unknown[]>

/** Minimal stand-in for the Supabase query builder: every filter is a
 *  no-op and awaiting the chain resolves to the table's fixture rows. */
function fakeClient(tables: Tables) {
  return {
    from(table: string) {
      const result = { data: tables[table] ?? [], error: null }
      const chain = {
        select: () => chain,
        eq: () => chain,
        gte: () => chain,
        then: (resolve: (v: typeof result) => unknown) => resolve(result),
      }
      return chain
    },
  }
}

const TODAY = '2026-12-15'

describe('getAllRoomStatuses', () => {
  it('derives green / orange / red per bedroom', async () => {
    const supabase = fakeClient({
      rooms: [{ id: 'empty' }, { id: 'occupied' }, { id: 'dirty' }, { id: 'cleaned' }, { id: 'no-templates' }, { id: 'old' }],
      bookings: [
        { check_in: '2026-12-14', check_out: '2026-12-17', guest_name: 'Alex', beds: { room_id: 'occupied' } },
        { check_in: '2026-12-10', check_out: '2026-12-14', guest_name: 'Bo', beds: { room_id: 'dirty' } },
        { check_in: '2026-12-10', check_out: '2026-12-13', guest_name: 'Cy', beds: { room_id: 'cleaned' } },
        { check_in: '2026-12-10', check_out: '2026-12-14', guest_name: 'Di', beds: { room_id: 'no-templates' } },
        // Checked out exactly STALENESS_DAYS ago: outside the window.
        { check_in: '2026-12-01', check_out: '2026-12-08', guest_name: 'Ed', beds: { room_id: 'old' } },
        { check_in: '2026-12-10', check_out: '2026-12-14', guest_name: 'Unbedded', beds: null },
      ],
      task_templates: [
        { id: 't-dirty', room_id: 'dirty' },
        { id: 't-clean-1', room_id: 'cleaned' },
        { id: 't-clean-2', room_id: 'cleaned' },
        { id: 't-old', room_id: 'old' },
      ],
      task_completions: [
        { task_template_id: 't-dirty', completed_at_date: '2026-12-12' }, // before checkout
        { task_template_id: 't-clean-1', completed_at_date: '2026-12-13' },
        { task_template_id: 't-clean-2', completed_at_date: '2026-12-14' },
      ],
    })

    const out = await getAllRoomStatuses(supabase, TODAY)
    expect(out.get('empty')).toEqual({ status: 'green', reason: 'Ready' })
    expect(out.get('occupied')).toEqual({ status: 'orange', reason: 'Occupied: Alex' })
    expect(out.get('dirty')).toEqual({ status: 'red', reason: 'Needs cleaning since 2026-12-14' })
    expect(out.get('cleaned')).toEqual({ status: 'green', reason: 'Ready · turnaround complete' })
    expect(out.get('no-templates')?.status).toBe('green')
    expect(out.get('old')?.status).toBe('green')
    expect(out.size).toBe(6)
  })

  it('lets a same-day check-in win over the previous checkout', async () => {
    const supabase = fakeClient({
      rooms: [{ id: 'r' }],
      bookings: [
        { check_in: '2026-12-10', check_out: TODAY, guest_name: 'Out', beds: { room_id: 'r' } },
        { check_in: TODAY, check_out: '2026-12-18', guest_name: null, beds: { room_id: 'r' } },
      ],
      task_templates: [{ id: 't', room_id: 'r' }],
      task_completions: [],
    })
    const out = await getAllRoomStatuses(supabase, TODAY)
    expect(out.get('r')).toEqual({ status: 'orange', reason: 'Occupied' })
  })

  it('treats a checkout today with no clean yet as red', async () => {
    const supabase = fakeClient({
      rooms: [{ id: 'r' }],
      bookings: [{ check_in: '2026-12-10', check_out: TODAY, guest_name: 'Out', beds: { room_id: 'r' } }],
      task_templates: [{ id: 't', room_id: 'r' }],
      task_completions: [],
    })
    const out = await getAllRoomStatuses(supabase, TODAY)
    expect(out.get('r')?.status).toBe('red')
  })
})
