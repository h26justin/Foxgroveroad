'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Flower2, Pencil, Plus, Trash2 } from 'lucide-react'
import type { PlantWithStatus } from '@/lib/plants'
import { Button, EmptyState, Icon, useConfirm, useToast } from '@/components/ui'
import { createPlant, updatePlant, deletePlant } from '../../plants/actions'

export default function PlantsAdminClient({
  initialPlants,
}: {
  initialPlants: PlantWithStatus[]
}) {
  const router = useRouter()
  const confirm = useConfirm()
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(initialPlants.length === 0)

  async function handleDelete(p: PlantWithStatus) {
    const ok = await confirm({
      title: `Delete “${p.name}”?`,
      body: 'Watering history will also be removed.',
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (!ok) return
    const r = await deletePlant(p.id)
    if (r.error) toast.error(r.error)
    else {
      toast.success('Plant deleted')
      startTransition(() => router.refresh())
    }
  }

  return (
    <>
      {/* Add new */}
      <div className="mb-6">
        {showAdd ? (
          <PlantForm
            mode="create"
            onSaved={() => {
              setShowAdd(false)
              toast.success('Plant added')
              startTransition(() => router.refresh())
            }}
            onCancel={() => setShowAdd(false)}
          />
        ) : (
          <Button variant="gold" onClick={() => setShowAdd(true)} icon={<Icon icon={Plus} size={18} />}>
            Add plant
          </Button>
        )}
      </div>

      {/* Table */}
      {initialPlants.length === 0 ? (
        <EmptyState icon={Flower2} compact title="No plants yet" body="Add one above." />
      ) : (
        <ul className="space-y-2">
          {initialPlants.map((p) => (
            <li key={p.id}>
              {editingId === p.id ? (
                <PlantForm
                  mode="edit"
                  plant={p}
                  onSaved={() => {
                    setEditingId(null)
                    toast.success('Plant saved')
                    startTransition(() => router.refresh())
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <PlantRowAdmin plant={p} onEdit={() => setEditingId(p.id)} onDelete={() => handleDelete(p)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function PlantRowAdmin({
  plant,
  onEdit,
  onDelete,
}: {
  plant: PlantWithStatus
  onEdit: () => void
  onDelete: () => void
}) {
  const tone = plant.status === 'ok' ? 'fg-tone-green' : plant.status === 'due' ? 'fg-tone-amber' : 'fg-tone-red'

  return (
    <div className="fg-card flex items-start gap-3" style={{ padding: '12px 14px' }}>
      <span className={`fg-dot ${tone} mt-1.5`} aria-hidden title={plant.reason} />
      <div className="flex-1 min-w-0">
        <div className="text-body font-semibold fg-ink">{plant.name}</div>
        <div className="text-meta fg-muted mt-0.5">
          {plant.location && <>{plant.location} · </>}
          every {plant.frequency_days}d{' · '}
          <span className={tone}>{plant.reason}</span>
        </div>
        {plant.notes && <div className="text-small fg-ink mt-1 whitespace-pre-wrap">{plant.notes}</div>}
      </div>
      <div className="flex gap-1.5 shrink-0">
        <Button variant="ghost" size="sm" onClick={onEdit} icon={<Icon icon={Pencil} size={16} />}>
          Edit
        </Button>
        <Button
          variant="subtle"
          size="sm"
          iconOnly
          onClick={onDelete}
          aria-label={`Delete ${plant.name}`}
          className="fg-tone-red"
        >
          <Icon icon={Trash2} size={16} />
        </Button>
      </div>
    </div>
  )
}

function PlantForm({
  mode,
  plant,
  onSaved,
  onCancel,
}: {
  mode: 'create' | 'edit'
  plant?: PlantWithStatus
  onSaved: () => void
  onCancel: () => void
}) {
  const id = useId()
  const [name, setName] = useState(plant?.name ?? '')
  const [location, setLocation] = useState(plant?.location ?? '')
  const [frequency, setFrequency] = useState(String(plant?.frequency_days ?? 7))
  const [notes, setNotes] = useState(plant?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit() {
    setError(null)
    setBusy(true)
    const fd = new FormData()
    if (plant) fd.append('id', plant.id)
    fd.append('name', name)
    fd.append('location', location)
    fd.append('frequency_days', frequency)
    fd.append('notes', notes)
    const result = mode === 'create' ? await createPlant(fd) : await updatePlant(fd)
    if (result.error) {
      setError(result.error)
      setBusy(false)
      return
    }
    setBusy(false)
    onSaved()
  }

  return (
    <div className="fg-card p-4 space-y-3" style={{ background: 'var(--color-card)' }}>
      <h3 className="text-title fg-ink">{mode === 'create' ? 'Add a plant' : `Edit ${plant?.name ?? 'plant'}`}</h3>

      <div>
        <label className="fg-label" htmlFor={`${id}-name`}>
          Plant name
        </label>
        <input
          id={`${id}-name`}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="fg-input"
          maxLength={200}
          placeholder="e.g. Kitchen herb planter"
          disabled={busy}
        />
      </div>

      <div>
        <label className="fg-label" htmlFor={`${id}-location`}>
          Location (optional)
        </label>
        <input
          id={`${id}-location`}
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="fg-input"
          placeholder="e.g. Kitchen window"
          disabled={busy}
        />
      </div>

      <div>
        <label className="fg-label" htmlFor={`${id}-frequency`}>
          Watering frequency (days)
        </label>
        <input
          id={`${id}-frequency`}
          type="number"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value)}
          className="fg-input"
          min={1}
          max={365}
          style={{ width: 120 }}
          disabled={busy}
        />
      </div>

      <div>
        <label className="fg-label" htmlFor={`${id}-notes`}>
          Notes (optional)
        </label>
        <textarea
          id={`${id}-notes`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="fg-input"
          rows={2}
          placeholder="e.g. Drought-tolerant, doesn't like full sun"
          disabled={busy}
        />
      </div>

      {error && (
        <div className="fg-msg-error" role="alert">
          {error}
        </div>
      )}

      <div className="flex gap-2">
        <Button variant="gold" onClick={handleSubmit} loading={busy} disabled={!name.trim()}>
          {mode === 'create' ? 'Add plant' : 'Save changes'}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
