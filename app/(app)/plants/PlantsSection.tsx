'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { PlantWithStatus } from '@/lib/plants'
import { ChevronRight, Droplets, Flower2, Undo2 } from 'lucide-react'
import { Button, Icon, useToast } from '@/components/ui'
import { recordPlantWatering, undoPlantWatering } from './actions'

/**
 * Plants checklist — appears inside the House (global) room body on the
 * housekeeping page. Each plant is its own tickable row. Cleaners and
 * admins can record a watering; partial progress is preserved through
 * the week (the row goes green once watered, but stays visible).
 */
export default function PlantsSection({
  initialPlants,
  canWater,
  currentUserId,
  isAdmin,
}: {
  initialPlants: PlantWithStatus[]
  canWater: boolean
  currentUserId: string
  isAdmin: boolean
}) {
  const router = useRouter()
  const [plants, setPlants] = useState<PlantWithStatus[]>(initialPlants)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(true)
  const [, startTransition] = useTransition()
  const toast = useToast()

  const dueCount = plants.filter(
    (p) => p.status === 'due' || p.status === 'overdue',
  ).length
  const okCount = plants.length - dueCount

  if (plants.length === 0) {
    // No plants yet → don't render at all (admin can add via /admin/plants)
    return null
  }

  async function handleWater(plant: PlantWithStatus) {
    setError(null)
    setBusy(plant.id)
    // Optimistic
    const prev = plants
    setPlants((cur) =>
      cur.map((p) =>
        p.id === plant.id
          ? {
              ...p,
              status: 'ok',
              reason: 'Watered today',
              wateredToday: true,
              lastWatered: new Date().toISOString().slice(0, 10),
              daysSinceWatered: 0,
              lastWateringId: 'optimistic-' + plant.id,
            }
          : p,
      ),
    )
    const result = await recordPlantWatering(plant.id)
    if (result.error) {
      setPlants(prev)
      setError(result.error)
      setBusy(null)
      return
    }
    // Replace optimistic id with real one
    setPlants((cur) =>
      cur.map((p) =>
        p.id === plant.id
          ? { ...p, lastWateringId: result.wateringId ?? null }
          : p,
      ),
    )
    setBusy(null)
    const wateredId = result.wateringId ?? null
    toast.success(`${plant.name} watered`, {
      onUndo: wateredId ? () => handleUndo({ ...plant, lastWateringId: wateredId }) : undefined,
    })
    startTransition(() => router.refresh())
  }

  async function handleUndo(plant: PlantWithStatus) {
    if (!plant.lastWateringId) return
    // No confirm — clicking Undo on a plant the user JUST watered is
    // already explicit enough. Optimistic UI + the action being
    // reversible (just water again) keeps this safe.
    setError(null)
    setBusy(plant.id)
    const prev = plants
    // Optimistic: roll the row back to "Never watered" for now; the
    // refresh below will pull the true previous state.
    setPlants((cur) =>
      cur.map((p) =>
        p.id === plant.id
          ? {
              ...p,
              status: 'overdue',
              reason: 'Updating…',
              wateredToday: false,
              lastWateringId: null,
            }
          : p,
      ),
    )
    const result = await undoPlantWatering(plant.lastWateringId)
    if (result.error) {
      setPlants(prev)
      setError(result.error)
      setBusy(null)
      return
    }
    setBusy(null)
    startTransition(() => router.refresh())
  }

  return (
    <div className="fg-completed-section" style={{ marginTop: 8 }}>
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="fg-completed-header"
        aria-expanded={expanded}
        style={{ background: 'transparent', width: '100%', textAlign: 'left' }}
      >
        <span className={`fg-room-chevron${expanded ? ' is-open' : ''}`} aria-hidden>
          <Icon icon={ChevronRight} size={14} />
        </span>
        <span className="flex-1 inline-flex items-center gap-1.5">
          <Icon icon={Flower2} size={16} className="fg-tone-green" />
          Plants
        </span>
        {dueCount > 0 && (
          <span className="fg-pill fg-pill-amber" style={{ marginRight: 8 }}>
            {dueCount} need water
          </span>
        )}
        <span className="fg-completed-count">
          {okCount}/{plants.length}
        </span>
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-2">
          {error && (
            <div className="fg-msg-error" role="alert">
              {error}
            </div>
          )}
          {plants.map((p) => (
            <PlantRow
              key={p.id}
              plant={p}
              canWater={canWater}
              isAdmin={isAdmin}
              currentUserId={currentUserId}
              isBusy={busy === p.id}
              onWater={() => handleWater(p)}
              onUndo={() => handleUndo(p)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function PlantRow({
  plant,
  canWater,
  isAdmin,
  currentUserId,
  isBusy,
  onWater,
  onUndo,
}: {
  plant: PlantWithStatus
  canWater: boolean
  isAdmin: boolean
  currentUserId: string
  isBusy: boolean
  onWater: () => void
  onUndo: () => void
}) {
  const tone = plant.status === 'ok' ? 'fg-tone-green' : plant.status === 'due' ? 'fg-tone-amber' : 'fg-tone-red'

  return (
    <div
      className="flex items-center gap-2.5 px-3 py-2 rounded-[10px]"
      style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)' }}
    >
      <span className={`fg-dot ${tone}`} aria-hidden />
      <div className="flex-1 min-w-0">
        <div className="text-small font-medium fg-ink">{plant.name}</div>
        <div className="text-meta fg-muted">
          {plant.location && <>{plant.location} · </>}
          <span className={tone}>{plant.reason}</span>
          <> · every {plant.frequency_days}d</>
        </div>
        {plant.notes && <div className="text-meta fg-ink italic mt-0.5">{plant.notes}</div>}
      </div>
      {canWater && plant.wateredToday && plant.lastWateringId ? (
        <Button
          variant="subtle"
          size="sm"
          onClick={onUndo}
          disabled={isBusy}
          title="Undo today's watering"
          icon={<Icon icon={Undo2} size={16} />}
          className="shrink-0"
        >
          Undo
        </Button>
      ) : canWater ? (
        <Button
          variant="gold"
          size="sm"
          onClick={onWater}
          loading={isBusy}
          icon={<Icon icon={Droplets} size={16} />}
          className="shrink-0"
        >
          Water
        </Button>
      ) : null}
    </div>
  )
}
