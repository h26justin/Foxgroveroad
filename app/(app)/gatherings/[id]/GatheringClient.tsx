'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil } from 'lucide-react'
import { Button, Icon, PageHeader } from '@/components/ui'
import { formatDate, formatDateShort } from '@/lib/dates'
import type { GatheringData } from '@/lib/gatherings/data'
import { deleteGathering, saveGathering } from '../actions'
import { FormDialog } from '../FormDialog'
import { GatheringFields } from '../GatheringsList'
import GuestsTab from './GuestsTab'
import ListsTab from './ListsTab'
import MealsTab from './MealsTab'
import PlanTab from './PlanTab'
import { TABS, type Tab } from './tabs'

export type TabProps = {
  data: GatheringData
  people: { id: string; full_name: string }[]
  canEdit: boolean
  today: string
}

export default function GatheringClient({ initialTab, ...props }: TabProps & { initialTab: Tab }) {
  const { data, canEdit } = props
  const g = data.gathering
  const router = useRouter()
  const [tab, setTab] = useState<Tab>(initialTab)
  const [editing, setEditing] = useState(false)

  function pick(t: Tab) {
    setTab(t)
    window.history.replaceState(null, '', `/gatherings/${g.id}?tab=${t}`)
  }

  return (
    <div>
      <PageHeader
        back={{ href: '/gatherings', label: 'Gatherings' }}
        title={g.name}
        description={
          <>
            {formatDateShort(g.starts_on)} to {formatDate(g.ends_on)}
            {canEdit && <> · {g.guest_visible ? 'Guests can see the plan' : 'Hidden from guests'}</>}
            {g.description && <span style={{ display: 'block', whiteSpace: 'pre-wrap', marginTop: 4 }}>{g.description}</span>}
          </>
        }
        actions={
          canEdit ? (
            <Button variant="ghost" icon={<Icon icon={Pencil} size={15} />} onClick={() => setEditing(true)}>
              Edit
            </Button>
          ) : undefined
        }
      />
      <nav className="fg-chip-strip mb-4" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.key} type="button" className={`fg-chip ${tab === t.key ? 'fg-chip-active' : ''}`} style={{ flex: 'none' }} aria-current={tab === t.key ? 'page' : undefined} onClick={() => pick(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab === 'plan' && <PlanTab {...props} />}
      {tab === 'guests' && <GuestsTab {...props} />}
      {tab === 'meals' && <MealsTab {...props} />}
      {tab === 'lists' && <ListsTab {...props} />}

      {editing && (
        <FormDialog
          title="Edit gathering"
          save={(fd) => saveGathering(g.id, fd)}
          remove={{
            label: `Delete ${g.name}?`,
            body: 'This removes its plan, guest list and lists for good. Recipes, tableware and bookings are kept.',
            run: async () => {
              const r = await deleteGathering(g.id)
              if (r.ok) router.push('/gatherings')
              return r
            },
          }}
          onClose={() => setEditing(false)}
        >
          <GatheringFields gathering={g} />
        </FormDialog>
      )}
    </div>
  )
}
